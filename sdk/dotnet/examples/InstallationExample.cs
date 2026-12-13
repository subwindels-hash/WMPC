using System;
using System.Text.Json;
using System.Threading.Tasks;
using Windels.Wmpc;

static class InstallationExample
{
    public static InstallationClient Connect(
        InstallationClient.Config config, Func<byte[], byte[]> signer)
        => new InstallationClient(config, signer);

    public static Task<InstallationClient.Binding> Pair(
        InstallationClient client, JsonElement approval, Guid requestId)
        => client.ActivateAsync(approval, requestId);

    public static async Task<string> Check(
        InstallationClient client, InstallationClient.Binding binding)
        => (await client.CheckAsync(binding, "1.2.0")).Use;
}
