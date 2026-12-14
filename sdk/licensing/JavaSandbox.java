import com.google.gson.*;
import com.windels.wmpc.sdk.InstallationClient;
import java.io.*;
import java.security.*;
import java.util.*;
import static java.nio.charset.StandardCharsets.UTF_8;

/** Test-only private pipe. No owner session, license key or network transport. */
public final class JavaSandbox {
    private static final Gson json = new Gson();
    private static final BufferedReader input = new BufferedReader(new InputStreamReader(System.in, UTF_8));
    private static final PrintWriter output = new PrintWriter(System.out, true, UTF_8);

    private static void result(Object value) {
        // Gson normally omits nulls; a null download or release is still a result.
        output.println("{\"result\":" + json.toJson(value) + "}");
    }

    private static InstallationClient.Response send(String url, Map<String, String> headers,
                                                      byte[] body, int limit) throws IOException {
        output.println(json.toJson(Map.of("request", Map.of("url", url, "headers", headers,
                                                          "body", new String(body, UTF_8)))));
        JsonObject reply = json.fromJson(input.readLine(), JsonObject.class);
        if (reply == null) throw new IOException();
        byte[] bytes = Base64.getDecoder().decode(reply.get("body").getAsString());
        if (bytes.length > limit) throw new IOException();
        return new InstallationClient.Response(reply.get("status").getAsInt(), bytes);
    }

    public static void main(String[] args) throws Exception {
        var keys = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
        var config = json.fromJson(input.readLine(), JsonObject.class);
        boolean https = config.get("origin").getAsString().matches("https://127[.]0[.]0[.]1:[0-9]+");
        if (!https && !config.get("origin").getAsString().equals("https://sandbox.windels.invalid"))
            throw new IllegalArgumentException();
        byte[] spki = keys.getPublic().getEncoded();
        config.addProperty("publicKey", Base64.getUrlEncoder().withoutPadding()
                .encodeToString(Arrays.copyOfRange(spki, 12, 44)));
        InstallationClient.Signer signer = bytes -> {
            Signature sig = Signature.getInstance("Ed25519");
            sig.initSign(keys.getPrivate());
            sig.update(bytes);
            return sig.sign();
        };
        var client = https ? new InstallationClient(config, signer)
                           : new InstallationClient(config, signer, JavaSandbox::send);
        result(client.descriptor());
        String line;
        while ((line = input.readLine()) != null) {
            JsonArray command = json.fromJson(line, JsonArray.class);
            JsonArray a = command.get(1).getAsJsonArray();
            var binding = json.fromJson(a.get(0), InstallationClient.Binding.class);
            String value = a.get(1).getAsString();
            try {
                switch (command.get(0).getAsString()) {
                    case "activate" -> result(client.activate(a.get(0).getAsJsonObject(), value));
                    case "check" -> result(client.check(binding, value));
                    case "release" -> {
                        client.release(binding, value, a.get(2).getAsString());
                        result(null);
                    }
                    case "download" -> {
                        var update = client.downloadUpdate(binding, value, a.get(2).getAsString(), "stable");
                        result(update == null ? null : Map.of("version", update.version(), "bytes",
                                Base64.getEncoder().encodeToString(update.bytes())));
                    }
                    default -> throw new IllegalArgumentException();
                }
            } catch (InstallationClient.Unavailable ignored) {
                output.println("{\"error\":true}");
            }
        }
    }
}
