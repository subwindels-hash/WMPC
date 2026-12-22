using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace Windels.Wmpc;

/// <summary>Online installation client. No owner session or private key storage.</summary>
public sealed class InstallationClient
{
    public sealed record OfflineLeaseStore(string PublicKey, Func<Task<JsonElement?>> Load,
                                           Func<JsonElement?, Task> Save);
    public sealed record Config(string Origin, int TenantId, int ProductId, string InstallationId,
                                string PublicKey, string Environment, string? Host = null,
                                OfflineLeaseStore? OfflineLease = null);
    public sealed record Binding(string ActivationId, string LicenseId);
    public sealed record Decision(string Use, bool? Support = null, bool? Updates = null);
    public sealed record Update(string Version, byte[] Bytes);
    public sealed class Unavailable : Exception
    {
        internal Unavailable() : base("Licensing operation unavailable")
        {
        }
    }
    private sealed class Rejected : Exception
    {
        internal int Status { get; }
        internal Rejected(int status) => Status = status;
    }

    private static readonly HttpClient DefaultHttp =
        new(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false });
    private readonly Config config;
    private readonly Func<byte[], byte[]> sign;
    private readonly HttpClient http;
    private readonly OfflineLeaseStore? offlineLease;
    private const string Hex = @"\A[a-f0-9]{64}\z";

    public InstallationClient(Config settings, Func<byte[], byte[]> signer,
                              HttpMessageHandler? handler = null)
    {
        try
        {
            Require(Regex.IsMatch(settings.Origin, @"\Ahttps://[a-z0-9.-]+(:[0-9]+)?\z") &&
                    settings.TenantId > 0 && settings.ProductId > 0 &&
                    settings.Environment is "PRODUCTION" or "STAGING" or "DEVELOPMENT" or
                                            "LOCALHOST" &&
                    (settings.Host == null || Regex.IsMatch(settings.Host, @"\A[a-z0-9.-]{1,253}\z")));
            Uuid(settings.InstallationId);
            RawKey(settings.PublicKey);
            if (settings.OfflineLease != null)
            {
                RawKey(settings.OfflineLease.PublicKey);
                Require(settings.OfflineLease.Load != null && settings.OfflineLease.Save != null);
            }
            offlineLease = settings.OfflineLease;
            config = settings;
            sign = signer;
            http = handler == null ? DefaultHttp : new HttpClient(handler, disposeHandler: false);
        }
        catch
        {
            throw new Unavailable();
        }
    }

    public Dictionary<string, object> Descriptor()
    {
        var result = new Dictionary<string, object> { ["productId"] = config.ProductId,
                                                      ["installationId"] = config.InstallationId,
                                                      ["publicKey"] = config.PublicKey,
                                                      ["environment"] = config.Environment };
        if (config.Host != null)
            result.Add("host", config.Host);
        return result;
    }

    private static void Require(bool ok)
    {
        if (!ok)
            throw new Unavailable();
    }
    private static string Text(JsonElement obj, string key) => obj.GetProperty(key).GetString() ??
                                                               throw new Unavailable();
    private static string Uuid(string value)
    {
        Require(Guid.ParseExact(value, "D").ToString("D") == value);
        return value;
    }
    private static Version Number(string value)
    {
        Require(Regex.IsMatch(value, @"\A(?:0|[1-9][0-9]{0,8})(?:\.(?:0|[1-9][0-9]{0,8})){2}\z"));
        return Version.Parse(value);
    }
    private static byte[] RawKey(string value)
    {
        Require(Regex.IsMatch(value, @"\A[A-Za-z0-9_-]{43}\z"));
        string standard = value.Replace('-', '+').Replace('_', '/') + "=";
        byte[] key = Convert.FromBase64String(standard);
        Require(Convert.ToBase64String(key) == standard);
        return key;
    }

    private async Task<byte[]> Post(string path, string id, object fields, Guid token, int limit)
    {
        string url = config.Origin + "/api/v1/licensing" + path;
        string tenant = config.TenantId.ToString(CultureInfo.InvariantCulture);
        byte[] bytes = JsonSerializer.SerializeToUtf8Bytes(fields);
        string digest = "sha-256=:" + Convert.ToBase64String(SHA256.HashData(bytes)) + ":";
        long now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        string parameters =
            "(\"@method\" \"@target-uri\" \"content-digest\" \"x-tenant-id\" \"idempotency-key\")" +
            FormattableString.Invariant(
                $";created={now};expires={now+60};nonce=\"{Guid.NewGuid()}\";keyid=\"{Uuid(id)}\";alg=\"ed25519\"");
        string message = string.Join("\n", "\"@method\": POST", "\"@target-uri\": " + url,
                                     "\"content-digest\": " + digest, "\"x-tenant-id\": " + tenant,
                                     "\"idempotency-key\": " + token, "\"@signature-params\": " + parameters);
        byte[] signature = sign(Encoding.UTF8.GetBytes(message));
        Require(signature.Length == 64);
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        request.Content = new ByteArrayContent(bytes);
        request.Content.Headers.ContentType = new MediaTypeHeaderValue("application/json");
        request.Headers.Add("X-Tenant-ID", tenant);
        request.Headers.Add("Idempotency-Key", token.ToString());
        request.Content.Headers.Add("Content-Digest", digest);
        request.Headers.Add("Signature-Input", "sig1=" + parameters);
        request.Headers.Add("Signature", "sig1=:" + Convert.ToBase64String(signature) + ":");
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        using var response =
            await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, timeout.Token)
                .ConfigureAwait(false);
        if ((int)response.StatusCode != (path == "/activations" ? 201 : 200))
            throw new Rejected((int)response.StatusCode);
        using var stream = await response.Content.ReadAsStreamAsync(timeout.Token).ConfigureAwait(false);
        byte[] buffer = new byte[limit + 1];
        int n =
            await stream.ReadAtLeastAsync(buffer, buffer.Length, false, timeout.Token).ConfigureAwait(false);
        Require(n <= limit);
        return buffer[..n];
    }

    private async Task<JsonElement> Json(string path, string id, object fields, Guid token)
    {
        using var doc = JsonDocument.Parse(await Post(path, id, fields, token, 131072).ConfigureAwait(false));
        Require(doc.RootElement.GetProperty("success").GetBoolean());
        return doc.RootElement.GetProperty("data").Clone();
    }

    public async Task<Binding> ActivateAsync(JsonElement approval, Guid requestId)
    {
        try
        {
            var installationId = config.InstallationId;
            var productId = config.ProductId;
            var pairingId = Text(approval, "pairingId");
            var challenge = Text(approval, "challenge");
            Require(approval.GetProperty("tenantId").GetInt32() == config.TenantId &&
                    approval.GetProperty("productId").GetInt32() == productId &&
                    Text(approval, "installationId") == installationId &&
                    Text(approval, "canonicalTarget") == (config.Host ?? "device:" + installationId) &&
                    Regex.IsMatch(challenge, Hex));
            object fields = new { pairingId, installationId, productId, challenge };
            if (approval.TryGetProperty("replacement", out var replacement))
            {
                Require(Text(replacement, "environment") == config.Environment);
                Uuid(Text(replacement, "activationId"));
                foreach (var field in replacement.EnumerateObject())
                    Require(field.Name is "activationId" or "environment");
                fields = new { pairingId, installationId, productId, challenge, replacement };
            }
            var data = await Json("/activations", pairingId, fields, requestId).ConfigureAwait(false);
            var d = data.GetProperty("decision");
            Require(d.GetProperty("productId").GetInt32() == productId);
            return new Binding(Uuid(Text(data, "activationId")), Uuid(Text(d, "licenseId")));
        }
        catch
        {
            throw new Unavailable();
        }
    }

    private async Task<Decision?> OfflineDecisionAsync(Binding binding)
    {
        if (offlineLease == null) return null;
        try
        {
            var cached = await offlineLease.Load().ConfigureAwait(false);
            Require(cached.HasValue);
            var lease = cached!.Value;
            string manifest = Text(lease, "manifest"), encoded = Text(lease, "signature");
            byte[] signature = Convert.FromBase64String(encoded);
            Require(signature.Length == 64 && Convert.ToBase64String(signature) == encoded);
            byte[] pin = RawKey(offlineLease.PublicKey);
            Require(sodium_init() >= 0 && crypto_sign_verify_detached(signature, Encoding.UTF8.GetBytes(manifest),
                (ulong)Encoding.UTF8.GetByteCount(manifest), pin) == 0);
            using var doc = JsonDocument.Parse(manifest);
            var payload = doc.RootElement;
            var decision = payload.GetProperty("decision");
            var issued = DateTimeOffset.Parse(Text(payload, "issuedAt"), CultureInfo.InvariantCulture);
            var expires = DateTimeOffset.Parse(Text(payload, "expiresAt"), CultureInfo.InvariantCulture);
            var now = DateTimeOffset.UtcNow;
            Require(payload.GetProperty("version").GetInt32() == 1 &&
                payload.GetProperty("tenantId").GetInt32() == config.TenantId &&
                payload.GetProperty("productId").GetInt32() == config.ProductId &&
                Text(payload, "licenseId") == binding.LicenseId && Text(payload, "activationId") == binding.ActivationId &&
                Text(decision, "use") == "allow" &&
                (decision.GetProperty("support").ValueKind is JsonValueKind.True or JsonValueKind.False) &&
                (decision.GetProperty("updates").ValueKind is JsonValueKind.True or JsonValueKind.False) &&
                issued <= now.AddMinutes(5) && expires > issued && expires - issued <= TimeSpan.FromHours(24) &&
                now < expires && Text(lease, "expiresAt") == Text(payload, "expiresAt"));
            return new Decision("allow", decision.GetProperty("support").GetBoolean(), decision.GetProperty("updates").GetBoolean());
        }
        catch { return null; }
    }

    public async Task<Decision> CheckAsync(Binding binding, string installedVersion)
    {
        bool serverResponded = false;
        try
        {
            string activationId = binding.ActivationId;
            Require(installedVersion.Length is > 0 and <= 80);
            var d = await Json("/installations/check", activationId,
                               new { activationId, productId = config.ProductId, installedVersion },
                               Guid.NewGuid()).ConfigureAwait(false);
            serverResponded = true;
            Require(d.GetProperty("productId").GetInt32() == config.ProductId &&
                    Text(d, "licenseId") == Uuid(binding.LicenseId));
            bool valid = d.GetProperty("activation").GetProperty("bindingValid").GetBoolean();
            bool allowed = d.GetProperty("use").GetProperty("allowed").GetBoolean();
            Require(!valid || !allowed || Text(d, "status") == "ACTIVE");
            bool support = d.GetProperty("support").GetProperty("allowed").GetBoolean();
            bool updates = d.GetProperty("updates").GetProperty("allowed").GetBoolean();
            string use = valid && allowed ? "allow" : "deny";
            if (offlineLease != null)
            {
                if (use == "allow" && d.TryGetProperty("offlineLease", out var lease) && lease.ValueKind == JsonValueKind.Object)
                    await offlineLease.Save(lease.Clone()).ConfigureAwait(false);
                else await offlineLease.Save(null).ConfigureAwait(false);
            }
            return new Decision(use, support, updates);
        }
        catch (Rejected error)
        {
            if (error.Status >= 400 && error.Status < 500 && error.Status != 429)
            {
                if (offlineLease != null) try { await offlineLease.Save(null).ConfigureAwait(false); } catch { }
                return new Decision("deny", false, false);
            }
        }
        catch
        {
            if (serverResponded) return new Decision("unavailable");
        }
        return await OfflineDecisionAsync(binding).ConfigureAwait(false) ?? new Decision("unavailable");
    }

    public async Task ReleaseAsync(Binding binding, string reason, Guid requestId)
    {
        try
        {
            var id = Uuid(binding.ActivationId);
            Require(reason.Trim().Length is >= 3 and <= 500);
            var data = await Json($"/activations/{id}/deactivate", id, new { reason }, requestId)
                           .ConfigureAwait(false);
            _ = data.GetProperty("closedAt").GetDateTimeOffset();
        }
        catch
        {
            throw new Unavailable();
        }
    }

    [DllImport("libsodium", CallingConvention = CallingConvention.Cdecl)]
    private static extern int sodium_init();
    [DllImport("libsodium", CallingConvention = CallingConvention.Cdecl)]
    private static extern int crypto_sign_verify_detached(byte[] sig, byte[] message, ulong length,
                                                          byte[] pin);

    private JsonElement Verify(JsonElement data, Version installed, byte[] pin, string channel)
    {
        var manifest = Encoding.UTF8.GetBytes(Text(data, "manifest"));
        var sig = Convert.FromBase64String(Text(data, "signature"));
        Require(sig.Length == 64 && Convert.ToBase64String(sig) == Text(data, "signature") &&
                sodium_init() >= 0 &&
                crypto_sign_verify_detached(sig, manifest, (ulong)manifest.Length, pin) == 0);
        var m = JsonSerializer.Deserialize<JsonElement>(manifest);
        var latest = data.GetProperty("latest");
        var minimum = m.GetProperty("minimumVersion").GetString();
        Require(Text(m, "keyId") == "windels-v1" && m.GetProperty("tenantId").GetInt32() == config.TenantId &&
                m.GetProperty("productId").GetInt32() == config.ProductId && Text(m, "channel") == channel &&
                Number(Text(m, "version")) > installed && (minimum == null || Number(minimum) <= installed) &&
                m.GetProperty("size").GetInt32() is > 0 and <= 16777216 &&
                Regex.IsMatch(Text(m, "sha256"), Hex) && !latest.GetProperty("withdrawn").GetBoolean() &&
                m.GetProperty("sequence").GetInt32() > 0 &&
                latest.GetProperty("sequence").GetInt32() == m.GetProperty("sequence").GetInt32());
        foreach (var k in new[] { "versionId", "version", "channel", "minimumVersion" })
            Require(m.GetProperty(k).GetString() == latest.GetProperty(k).GetString());
        return m;
    }

    public async Task<Update?> DownloadUpdateAsync(Binding binding, string installedVersion, string pinnedKey,
                                                   string channel = "stable")
    {
        try
        {
            var activationId = binding.ActivationId;
            var licenseId = Uuid(binding.LicenseId);
            var installed = Number(installedVersion);
            var pin = RawKey(pinnedKey);
            Require(channel is "stable" or "beta");
            var d = await Json("/updates/check", activationId,
                               new { activationId, productId = config.ProductId, installedVersion, channel },
                               Guid.NewGuid())
                        .ConfigureAwait(false);
            bool available = d.GetProperty("available").GetBoolean(),
                 compatible = d.GetProperty("compatible").GetBoolean(),
                 eligible = d.GetProperty("eligible").GetBoolean();
            Require(d.GetProperty("updates").GetProperty("allowed").GetBoolean() == eligible);
            if (!available || !compatible || !eligible)
                return null;
            var m = Verify(d, installed, pin, channel);
            var versionId = Uuid(Text(m, "versionId"));
            var g = await Json("/downloads", activationId, new { activationId, licenseId, versionId },
                               Guid.NewGuid())
                        .ConfigureAwait(false);
            var grant = Text(g, "grant");
            int size = m.GetProperty("size").GetInt32();
            Require(Regex.IsMatch(grant, Hex) && size == g.GetProperty("size").GetInt32() &&
                    Text(m, "sha256") == Text(g, "sha256") && Text(m, "version") == Text(g, "version"));
            var bytes = await Post("/downloads/consume", activationId, new { activationId, grant },
                                   Guid.NewGuid(), size)
                            .ConfigureAwait(false);
            Require(bytes.Length == size &&
                    Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant() == Text(m, "sha256"));
            return new Update(Text(m, "version"), bytes);
        }
        catch
        {
            throw new Unavailable();
        }
    }
}
