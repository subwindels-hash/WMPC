using System;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Windels.Wmpc;

// Test-only installation worker. The parent owns the only loopback socket.
sealed class Sandbox : HttpMessageHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
    {
        var headers = request.Headers.Concat(request.Content!.Headers).ToDictionary(h => h.Key, h => h.Value.Single());
        var body = await request.Content.ReadAsStringAsync(token);
        Console.WriteLine(JsonSerializer.Serialize(new { request = new { url = request.RequestUri, headers, body } }));
        var reply = JsonSerializer.Deserialize<JsonElement>(Console.ReadLine()!);
        if (reply.ValueKind == JsonValueKind.Null) throw new TimeoutException();
        return new HttpResponseMessage((HttpStatusCode)reply.GetProperty("status").GetInt32()) {
            Content = new ByteArrayContent(reply.GetProperty("body").GetBytesFromBase64())
        };
    }

    public static async Task Run(JsonSerializerOptions options, string publicKey, Func<byte[], byte[]> sign)
    {
        var config = JsonSerializer.Deserialize<InstallationClient.Config>(Console.ReadLine()!, options)!
            with { PublicKey = publicKey };
        bool https = System.Text.RegularExpressions.Regex.IsMatch(config.Origin, @"\Ahttps://127[.]0[.]0[.]1:[0-9]+\z");
        if (!https && config.Origin != "https://sandbox.windels.invalid") throw new ArgumentException();
        using var pipe = https ? null : new Sandbox();
        var client = new InstallationClient(config, sign, pipe);
        // Always preserve the result field, while omitting absent decision flags.
        void Result(object? value) => Console.WriteLine("{\"result\":" + JsonSerializer.Serialize(value, options) + "}");
        Result(client.Descriptor());
        while (Console.ReadLine() is string line)
        {
            var command = JsonSerializer.Deserialize<JsonElement>(line);
            var a = command[1];
            var binding = a[0].Deserialize<InstallationClient.Binding>(options)!;
            var value = a[1].GetString()!;
            try
            {
                switch (command[0].GetString())
                {
                    case "activate": Result(await client.ActivateAsync(a[0], Guid.Parse(value))); break;
                    case "check": Result(await client.CheckAsync(binding, value)); break;
                    case "release":
                        await client.ReleaseAsync(binding, value, a[2].GetGuid());
                        Result(null);
                        break;
                    case "download":
                        Result(await client.DownloadUpdateAsync(binding, value, a[2].GetString()!));
                        break;
                    default: throw new ArgumentException();
                }
            }
            catch (InstallationClient.Unavailable)
            {
                Console.WriteLine("{\"error\":true}");
            }
        }
    }
}
