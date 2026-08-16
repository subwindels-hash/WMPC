using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;

namespace Windels.Wmpc;

/// <summary>Raised for non-2xx responses (and network failures with status 0).</summary>
public sealed class WmpcApiException : Exception
{
    public WmpcApiException(int status, string code, string message) : base(message)
    {
        Status = status;
        Code = code;
    }

    public int Status { get; }

    public string Code { get; }
}

/// <summary>
/// WMPC SDK runtime — hand-written (only WmpcOperations.cs is generated).
/// Uses HttpClient + System.Text.Json (both built into .NET — no NuGet deps).
/// </summary>
public sealed class WmpcClient
{
    private readonly HttpClient _http;
    private readonly string _baseUrl;
    private string? _token;
    private string? _tenantId;

    public WmpcClient(string baseUrl = "http://localhost:5000", string? token = null, string? tenantId = null)
    {
        _baseUrl = baseUrl.TrimEnd('/');
        _token = token;
        _tenantId = tenantId;
        _http = new HttpClient { Timeout = TimeSpan.FromSeconds(60) };
    }

    public void SetToken(string? token) => _token = token;

    public void SetTenantId(string? tenantId) => _tenantId = tenantId;

    /// <summary>
    /// Perform an HTTP request. Path params are URL-encoded into {name}
    /// placeholders; query entries with null values are skipped; a non-null
    /// body is JSON-serialized.
    /// </summary>
    public async Task<object?> Request(
        string method,
        string path,
        Dictionary<string, object?>? pathParams = null,
        Dictionary<string, object?>? query = null,
        object? body = null)
    {
        var p = path;
        if (pathParams != null)
        {
            foreach (var (key, value) in pathParams)
            {
                p = p.Replace("{" + key + "}", Uri.EscapeDataString(Convert.ToString(value) ?? ""));
            }
        }
        var qs = new List<string>();
        if (query != null)
        {
            foreach (var (key, value) in query)
            {
                if (value == null) continue;
                qs.Add($"{Uri.EscapeDataString(key)}={Uri.EscapeDataString(Convert.ToString(value) ?? "")}");
            }
        }
        var url = _baseUrl + p + (qs.Count > 0 ? "?" + string.Join("&", qs) : "");

        using var req = new HttpRequestMessage(new HttpMethod(method), url);
        req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        if (!string.IsNullOrEmpty(_token))
        {
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _token);
        }
        if (!string.IsNullOrEmpty(_tenantId))
        {
            req.Headers.Add("X-Tenant-ID", _tenantId);
        }
        if (body != null)
        {
            req.Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
        }

        using var resp = await _http.SendAsync(req);
        var raw = await resp.Content.ReadAsStringAsync();
        if (!resp.IsSuccessStatusCode)
        {
            var code = "HTTP_ERROR";
            var message = raw;
            try
            {
                using var doc = JsonDocument.Parse(raw);
                if (doc.RootElement.TryGetProperty("code", out var c)) code = c.GetString() ?? code;
                if (doc.RootElement.TryGetProperty("message", out var m)) message = m.GetString() ?? message;
            }
            catch (JsonException)
            {
                // non-JSON error body — keep the raw text as the message
            }
            throw new WmpcApiException((int)resp.StatusCode, code, message);
        }
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }
        try
        {
            return JsonSerializer.Deserialize<object?>(raw);
        }
        catch (JsonException)
        {
            return raw;
        }
    }
}
