using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading;
using System.Threading.Tasks;
using Windels.Wmpc;

class Runner : HttpMessageHandler
{
    [DllImport("libsodium")]
    static extern int sodium_init();
    [DllImport("libsodium")]
    static extern int crypto_sign_keypair(byte[] pk, byte[] sk);
    [DllImport("libsodium")]
    static extern int crypto_sign_detached(byte[] sig, out ulong len, byte[] msg, ulong n, byte[] sk);
    readonly List<object> transcript = new();
    readonly Queue<JsonElement> replies = new();

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,
                                                                 CancellationToken token)
    {
        var headers =
            request.Headers.Concat(request.Content!.Headers).ToDictionary(h => h.Key, h => h.Value.Single());
        transcript.Add(
            new object[] { request.RequestUri!, headers, await request.Content.ReadAsStringAsync(token) });
        var r = replies.Dequeue();
        if (r.ValueKind == JsonValueKind.Null)
            throw new TimeoutException("synthetic private detail");
        return new HttpResponseMessage(
            (HttpStatusCode)r[0].GetInt32()) { Content = new StringContent(r[1].GetString()!) };
    }

    static void Main(string[] args)
    {
        var options =
            new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
                                        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull };
        var pk = new byte[32];
        var sk = new byte[64];
        if (sodium_init() < 0 || crypto_sign_keypair(pk, sk) != 0)
            throw new Exception();
        byte[] Sign(byte[] msg)
        {
            byte[] sig = new byte[64];
            if (crypto_sign_detached(sig, out ulong n, msg, (ulong)msg.Length, sk) != 0 || n != 64)
                throw new Exception();
            return sig;
        }
        string publicKey = Convert.ToBase64String(pk).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        if (args.Length == 1 && args[0] == "sandbox")
        {
            Sandbox.Run(options, publicKey, Sign).GetAwaiter().GetResult();
            return;
        }
        var suite = JsonSerializer.Deserialize<JsonElement>(Console.In.ReadToEnd());
        var config = suite.GetProperty("config").Deserialize<InstallationClient.Config>(
            options)! with { PublicKey = publicKey };
        if (!publicKey.Equals(InstallationExample.Connect(config, Sign).Descriptor()["publicKey"]))
            throw new Exception();
        using var mock = new Runner();
        var client = new InstallationClient(config, Sign, mock);
        foreach (var c in suite.GetProperty("cases").EnumerateArray())
        {
            foreach (var r in c.GetProperty("replies").EnumerateArray())
                mock.replies.Enqueue(r);
            var a = c.GetProperty("args");
            var binding = a[0].Deserialize<InstallationClient.Binding>(options)!;
            string value = a[1].GetString()!;
            object? result = null;
            try
            {
                switch (c.GetProperty("method").GetString())
                {
                case "activate":
                    result =
                        InstallationExample.Pair(client, a[0], Guid.Parse(value)).GetAwaiter().GetResult();
                    break;
                case "check":
                    result = client.CheckAsync(binding, value).GetAwaiter().GetResult();
                    break;
                case "release":
                    client.ReleaseAsync(binding, value, a[2].GetGuid()).GetAwaiter().GetResult();
                    break;
                case "downloadUpdate":
                    var u = client.DownloadUpdateAsync(binding, value, a[2].GetString()!)
                                .GetAwaiter()
                                .GetResult();
                    if (u != null)
                        result = new { u.Version, bytes = Encoding.UTF8.GetString(u.Bytes) };
                    break;
                default:
                    throw new Exception();
                }
            }
            catch (InstallationClient.Unavailable ex)
                when (ex.Message == "Licensing operation unavailable" && ex.InnerException == null)
            {
                result = "error";
            }
            var actual = JsonSerializer.SerializeToNode(result, options);
            var expected = System.Text.Json.Nodes.JsonNode.Parse(c.GetProperty("expected").GetRawText());
            if (mock.replies.Count > 0 || !System.Text.Json.Nodes.JsonNode.DeepEquals(actual, expected))
                throw new Exception(c.GetProperty("name").GetString());
        }
        Console.Write(JsonSerializer.Serialize(new { publicKey, mock.transcript }));
    }
}
