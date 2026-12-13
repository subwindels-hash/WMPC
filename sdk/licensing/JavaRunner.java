import com.google.gson.*;
import com.windels.wmpc.sdk.InstallationClient;
import java.io.*;
import java.security.*;
import java.util.*;
import static java.nio.charset.StandardCharsets.UTF_8;

public class JavaRunner {
    public static void main(String[] args) throws Exception {
        Gson json = new Gson();
        var suite = json.fromJson(new InputStreamReader(System.in, UTF_8), JsonObject.class);
        var keys = KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
        byte[] spki = keys.getPublic().getEncoded();
        String pub = Base64.getUrlEncoder().withoutPadding().encodeToString(Arrays.copyOfRange(spki, 12, 44));
        JsonObject config = suite.getAsJsonObject("config");
        config.addProperty("publicKey", pub);
        List<Object> transcript = new ArrayList<>();
        Queue<JsonElement> replies = new ArrayDeque<>();
        InstallationClient.Signer signer = bytes -> {
            Signature sig = Signature.getInstance("Ed25519");
            sig.initSign(keys.getPrivate());
            sig.update(bytes);
            return sig.sign();
        };
        if (!InstallationExample.connect(config, signer)
                .descriptor()
                .get("publicKey")
                .getAsString()
                .equals(pub))
            throw new AssertionError();
        var client = new InstallationClient(config, signer, (url, headers, body, limit) -> {
            transcript.add(List.of(url, headers, new String(body, UTF_8)));
            var next = replies.remove();
            if (next.isJsonNull())
                throw new IOException("synthetic private detail");
            JsonArray r = next.getAsJsonArray();
            return new InstallationClient.Response(
                r.get(0).getAsInt(), r.get(1).getAsString().getBytes(UTF_8));
        });
        for (JsonElement entry : suite.getAsJsonArray("cases")) {
            JsonObject c = entry.getAsJsonObject();
            c.getAsJsonArray("replies").forEach(replies::add);
            JsonArray a = c.getAsJsonArray("args");
            var binding = json.fromJson(a.get(0), InstallationClient.Binding.class);
            String value = a.get(1).getAsString();
            Object result;
            try {
                result = switch (c.get("method").getAsString()) {
                    case "activate" -> InstallationExample.pair(client, a.get(0).getAsJsonObject(), value);
                    case "check" -> client.check(binding, value);
                    case "release" -> {
                        client.release(binding, value, a.get(2).getAsString());
                        yield null;
                    }
                    case "downloadUpdate" -> {
                        var update = client.downloadUpdate(binding, value, a.get(2).getAsString(), "stable");
                        yield update == null
                            ? null
                            : Map.of("version", update.version(), "bytes", new String(update.bytes(), UTF_8));
                    }
                    default -> throw new AssertionError();
                };
            } catch (InstallationClient.Unavailable e) {
                if (!e.getMessage().equals("Licensing operation unavailable") || e.getCause() != null)
                    throw new AssertionError();
                result = "error";
            }
            if (!json.toJsonTree(result).equals(c.get("expected")) || !replies.isEmpty())
                throw new AssertionError(c.get("name"));
        }
        System.out.print(json.toJson(Map.of("publicKey", pub, "transcript", transcript)));
    }
}
