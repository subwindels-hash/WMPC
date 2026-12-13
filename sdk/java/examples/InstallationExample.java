import com.google.gson.JsonObject;
import com.windels.wmpc.sdk.InstallationClient;

class InstallationExample {
    static InstallationClient connect(JsonObject config, InstallationClient.Signer signer) {
        return new InstallationClient(config, signer);
    }

    static InstallationClient.Binding pair(InstallationClient client, JsonObject approval, String requestId) {
        return client.activate(approval, requestId);
    }

    static String check(InstallationClient client, InstallationClient.Binding binding) {
        return client.check(binding, "1.2.0").use();
    }
}
