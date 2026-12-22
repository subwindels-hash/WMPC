package com.windels.wmpc.sdk;

import com.google.gson.*;
import java.net.URI;
import java.nio.ByteBuffer;
import java.security.*;
import java.security.spec.X509EncodedKeySpec;
import java.time.Instant;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;
import static java.nio.charset.StandardCharsets.UTF_8;

/** Online installation profile. Keep the signing handle in trusted host storage. */
public final class InstallationClient {
    public interface Signer {
        byte[] sign(byte[] message) throws Exception;
    }
    public interface Transport {
        Response send(String url, Map<String, String> headers, byte[] body, int limit) throws Exception;
    }
    public interface OfflineLeaseStore {
        String publicKey();
        JsonObject load() throws Exception;
        void save(JsonObject lease) throws Exception;
    }
    private static final class Rejected extends RuntimeException {
        private static final long serialVersionUID = 1L;
        final int status;
        Rejected(int status) { this.status = status; }
    }
    public record Response(int status, byte[] body) {}
    public record Binding(String activationId, String licenseId) {}
    public record Decision(String use, Boolean support, Boolean updates) {}
    public record Update(String version, byte[] bytes) {}
    public static final class Unavailable extends RuntimeException {
        private static final long serialVersionUID = 1L;
        private Unavailable() {
            super("Licensing operation unavailable");
        }
    }

    private static final Gson JSON = new GsonBuilder().setStrictness(Strictness.STRICT).create();
    private static final String HEX = "[a-f0-9]{64}";
    private final String origin;
    private final int tenant, product;
    private final JsonObject descriptor;
    private final Signer signer;
    private final Transport transport;
    private final OfflineLeaseStore offlineLeaseStore;

    public InstallationClient(JsonObject config, Signer signer) {
        this(config, signer, InstallationClient::https, null);
    }

    public InstallationClient(JsonObject config, Signer signer, Transport transport) {
        this(config, signer, transport, null);
    }

    public InstallationClient(JsonObject config, Signer signer, Transport transport, OfflineLeaseStore offlineLeaseStore) {
        try {
            origin = text(config, "origin");
            require(origin.matches("https://[a-z0-9.-]+(:[0-9]+)?"));
            tenant = positive(config, "tenantId");
            product = positive(config, "productId");
            uuid(text(config, "installationId"));
            rawKey(text(config, "publicKey"));
            require(Set.of("PRODUCTION", "STAGING", "DEVELOPMENT", "LOCALHOST")
                    .contains(text(config, "environment")));
            if (config.has("host"))
                require(text(config, "host").matches("[a-z0-9.-]{1,253}"));
            descriptor = new JsonObject();
            for (String k : List.of("productId", "installationId", "publicKey", "environment", "host"))
                if (config.has(k))
                    descriptor.add(k, config.get(k));
            this.signer = signer;
            this.transport = transport;
            if (offlineLeaseStore != null) rawKey(offlineLeaseStore.publicKey());
            this.offlineLeaseStore = offlineLeaseStore;
        } catch (Exception ignored) {
            throw new Unavailable();
        }
    }

    public JsonObject descriptor() {
        return descriptor.deepCopy();
    }
    private static void require(boolean condition) {
        if (!condition)
            throw new Unavailable();
    }
    private static String text(JsonObject obj, String k) {
        JsonPrimitive v = obj.getAsJsonPrimitive(k);
        require(v.isString());
        return v.getAsString();
    }
    private static boolean flag(JsonObject obj, String k) {
        JsonPrimitive v = obj.getAsJsonPrimitive(k);
        require(v.isBoolean());
        return v.getAsBoolean();
    }
    private static int positive(JsonObject obj, String k) {
        JsonPrimitive v = obj.getAsJsonPrimitive(k);
        require(v.isNumber() && v.getAsString().matches("[1-9][0-9]*"));
        return Integer.parseInt(v.getAsString());
    }
    private static String uuid(String s) {
        require(UUID.fromString(s).toString().equals(s));
        return s;
    }
    private static String fresh() {
        return UUID.randomUUID().toString();
    }
    private static byte[] rawKey(String pin) {
        byte[] key = Base64.getUrlDecoder().decode(pin);
        require(key.length == 32 && Base64.getUrlEncoder().withoutPadding().encodeToString(key).equals(pin));
        return key;
    }
    private static int[] version(String v) {
        require(v.matches("(?:0|[1-9][0-9]{0,8})(?:\\.(?:0|[1-9][0-9]{0,8})){2}"));
        return Arrays.stream(v.split("\\.")).mapToInt(Integer::parseInt).toArray();
    }
    private static String b64(byte[] bytes) {
        return Base64.getEncoder().encodeToString(bytes);
    }
    private static byte[] hash(byte[] bytes) throws Exception {
        return MessageDigest.getInstance("SHA-256").digest(bytes);
    }
    private static Response https(String url, Map<String, String> headers, byte[] body, int limit)
        throws Exception {
        HttpsURLConnection conn = (HttpsURLConnection) URI.create(url).toURL().openConnection();
        try {
            conn.setInstanceFollowRedirects(false);
            conn.setUseCaches(false);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setFixedLengthStreamingMode(body.length);
            headers.forEach(conn::setRequestProperty);
            try (var stream = conn.getOutputStream()) {
                stream.write(body);
            }
            int status = conn.getResponseCode();
            var stream = status >= 200 && status < 400 ? conn.getInputStream() : conn.getErrorStream();
            if (stream == null) return new Response(status, new byte[0]);
            try (stream) {
                return new Response(status, stream.readNBytes(limit + 1));
            }
        } finally {
            conn.disconnect();
        }
    }

    private byte[] post(String path, String id, Map<String, ?> fields, String token, int limit)
        throws Exception {
        String url = origin + "/api/v1/licensing" + path;
        byte[] bytes = JSON.toJson(fields).getBytes(UTF_8);
        String digest = "sha-256=:" + b64(hash(bytes)) + ":";
        long now = Instant.now().getEpochSecond();
        String params = "(\"@method\" \"@target-uri\" \"content-digest\" \"x-tenant-id\" \"idempotency-key\")"
            + ";created=" + now + ";expires=" + (now + 60) + ";nonce=\"" + fresh() + "\";keyid=\"" + uuid(id)
            + "\";alg=\"ed25519\"";
        String base = String.join("\n", "\"@method\": POST", "\"@target-uri\": " + url,
            "\"content-digest\": " + digest, "\"x-tenant-id\": " + tenant,
            "\"idempotency-key\": " + uuid(token), "\"@signature-params\": " + params);
        byte[] sig = signer.sign(base.getBytes(UTF_8));
        require(sig.length == 64);
        var headers = Map.of("Content-Type", "application/json", "X-Tenant-ID", Integer.toString(tenant),
            "Idempotency-Key", token, "Content-Digest", digest, "Signature-Input", "sig1=" + params,
            "Signature", "sig1=:" + b64(sig) + ":");
        Response r = transport.send(url, headers, bytes, limit);
        if (r.status != (path.equals("/activations") ? 201 : 200)) throw new Rejected(r.status);
        require(r.body.length <= limit);
        return r.body;
    }
    private JsonObject json(String path, String id, Map<String, ?> fields, String token) throws Exception {
        byte[] bytes = post(path, id, fields, token, 131072);
        String text = UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
        JsonObject obj = JSON.fromJson(text, JsonObject.class);
        require(flag(obj, "success"));
        return Objects.requireNonNull(obj.getAsJsonObject("data"));
    }

    public Binding activate(JsonObject pairing, String requestId) {
        try {
            String installation = text(descriptor, "installationId");
            String target = descriptor.has("host") ? text(descriptor, "host") : "device:" + installation;
            require(positive(pairing, "tenantId") == tenant && positive(pairing, "productId") == product
                && text(pairing, "installationId").equals(installation)
                && text(pairing, "canonicalTarget").equals(target));
            String id = text(pairing, "pairingId"), challenge = text(pairing, "challenge");
            require(challenge.matches(HEX));
            Map<String, Object> fields = new LinkedHashMap<>();
            fields.put("pairingId", id);
            fields.put("productId", product);
            fields.put("installationId", installation);
            fields.put("challenge", challenge);
            if (pairing.has("replacement")) {
                JsonObject link = pairing.getAsJsonObject("replacement");
                require(link.size() == 2 && text(link, "environment").equals(text(descriptor, "environment")));
                uuid(text(link, "activationId"));
                fields.put("replacement", link);
            }
            var data = json("/activations", id, fields, requestId);
            var decision = data.getAsJsonObject("decision");
            require(positive(decision, "productId") == product);
            return new Binding(uuid(text(data, "activationId")), uuid(text(decision, "licenseId")));
        } catch (Exception ignored) {
            throw new Unavailable();
        }
    }
    private Decision offlineDecision(Binding binding) {
        if (offlineLeaseStore == null) return null;
        try {
            JsonObject cached = offlineLeaseStore.load();
            require(cached != null && cached.has("manifest") && cached.has("signature") && cached.has("expiresAt"));
            String manifest = text(cached, "manifest"), encoded = text(cached, "signature");
            byte[] sig = Base64.getDecoder().decode(encoded);
            require(Base64.getEncoder().encodeToString(sig).equals(encoded) && sig.length == 64);
            byte[] pin = rawKey(offlineLeaseStore.publicKey());
            byte[] spki = ByteBuffer.allocate(44).put(HexFormat.of().parseHex("302a300506032b6570032100")).put(pin).array();
            Signature verifier = Signature.getInstance("Ed25519");
            verifier.initVerify(KeyFactory.getInstance("Ed25519").generatePublic(new X509EncodedKeySpec(spki)));
            verifier.update(manifest.getBytes(UTF_8));
            require(verifier.verify(sig));
            JsonObject payload = JsonParser.parseString(manifest).getAsJsonObject();
            JsonObject decision = payload.getAsJsonObject("decision");
            Instant issued = Instant.parse(text(payload, "issuedAt")), expires = Instant.parse(text(payload, "expiresAt"));
            Instant now = Instant.now();
            require(positive(payload, "version") == 1 && positive(payload, "tenantId") == tenant
                && positive(payload, "productId") == product && text(payload, "licenseId").equals(binding.licenseId)
                && text(payload, "activationId").equals(binding.activationId) && text(decision, "use").equals("allow")
                && decision.get("support").isJsonPrimitive() && decision.getAsJsonPrimitive("support").isBoolean()
                && decision.get("updates").isJsonPrimitive() && decision.getAsJsonPrimitive("updates").isBoolean()
                && !issued.isAfter(now.plusSeconds(300)) && expires.isAfter(issued)
                && expires.toEpochMilli() - issued.toEpochMilli() <= 86400000 && now.isBefore(expires)
                && text(cached, "expiresAt").equals(text(payload, "expiresAt")));
            return new Decision("allow", flag(decision, "support"), flag(decision, "updates"));
        } catch (Exception ignored) { return null; }
    }

    public Decision check(Binding binding, String installedVersion) {
        boolean serverResponded = false;
        try {
            String id = binding.activationId;
            require(!installedVersion.isEmpty() && installedVersion.length() <= 80);
            var data = json("/installations/check", id,
                Map.of("activationId", id, "productId", product, "installedVersion", installedVersion),
                fresh());
            serverResponded = true;
            require(positive(data, "productId") == product
                && text(data, "licenseId").equals(uuid(binding.licenseId)));
            boolean valid = flag(data.getAsJsonObject("activation"), "bindingValid");
            boolean allowed = flag(data.getAsJsonObject("use"), "allowed");
            require(!valid || !allowed || text(data, "status").equals("ACTIVE"));
            boolean support = flag(data.getAsJsonObject("support"), "allowed");
            boolean updates = flag(data.getAsJsonObject("updates"), "allowed");
            String use = valid && allowed ? "allow" : "deny";
            if (offlineLeaseStore != null) {
                if (use.equals("allow") && data.has("offlineLease") && data.get("offlineLease").isJsonObject())
                    offlineLeaseStore.save(data.getAsJsonObject("offlineLease").deepCopy());
                else offlineLeaseStore.save(null);
            }
            return new Decision(use, support, updates);
        } catch (Rejected rejected) {
            if (rejected.status >= 400 && rejected.status < 500 && rejected.status != 429) {
                if (offlineLeaseStore != null) try { offlineLeaseStore.save(null); } catch (Exception ignored) {}
                return new Decision("deny", false, false);
            }
        } catch (Exception ignored) {
            if (serverResponded) return new Decision("unavailable", null, null);
        }
        Decision offline = offlineDecision(binding);
        return offline == null ? new Decision("unavailable", null, null) : offline;
    }
    public void release(Binding binding, String reason, String requestId) {
        try {
            String id = uuid(binding.activationId);
            require(reason.strip().length() >= 3 && reason.strip().length() <= 500);
            Instant.parse(
                text(json("/activations/" + id + "/deactivate", id, Map.of("reason", reason), requestId),
                    "closedAt"));
        } catch (Exception ignored) {
            throw new Unavailable();
        }
    }

    private JsonObject verify(JsonObject data, int[] installed, byte[] pin, String channel) throws Exception {
        // RFC 8410 SubjectPublicKeyInfo prefix for a raw Ed25519 public key.
        byte[] spki =
            ByteBuffer.allocate(44).put(HexFormat.of().parseHex("302a300506032b6570032100")).put(pin).array();
        Signature verifier = Signature.getInstance("Ed25519");
        verifier.initVerify(KeyFactory.getInstance("Ed25519").generatePublic(new X509EncodedKeySpec(spki)));
        String manifest = text(data, "manifest"), signature = text(data, "signature");
        verifier.update(manifest.getBytes(UTF_8));
        byte[] sig = Base64.getDecoder().decode(signature);
        require(b64(sig).equals(signature) && verifier.verify(sig));
        JsonObject m = JSON.fromJson(manifest, JsonObject.class), latest = data.getAsJsonObject("latest");
        require(text(m, "keyId").equals("windels-v1") && positive(m, "tenantId") == tenant
            && positive(m, "productId") == product && text(m, "channel").equals(channel)
            && Arrays.compare(version(text(m, "version")), installed) > 0
            && (m.get("minimumVersion").isJsonNull()
                || Arrays.compare(version(text(m, "minimumVersion")), installed) <= 0)
            && positive(m, "size") <= 16777216 && text(m, "sha256").matches(HEX) && !flag(latest, "withdrawn")
            && positive(m, "sequence") == positive(latest, "sequence"));
        for (String k : List.of("versionId", "channel", "version", "minimumVersion"))
            require(m.get(k).equals(latest.get(k)));
        return m;
    }
    public Update downloadUpdate(Binding binding, String installedVersion, String pinnedKey, String channel) {
        try {
            String id = binding.activationId;
            uuid(binding.licenseId);
            int[] installed = version(installedVersion);
            byte[] pin = rawKey(pinnedKey);
            require(Set.of("stable", "beta").contains(channel));
            var data = json("/updates/check", id,
                Map.of("activationId", id, "productId", product, "installedVersion", installedVersion,
                    "channel", channel),
                fresh());
            boolean available = flag(data, "available"), compatible = flag(data, "compatible"),
                    eligible = flag(data, "eligible");
            require(eligible == flag(data.getAsJsonObject("updates"), "allowed"));
            if (!available || !compatible || !eligible)
                return null;
            var m = verify(data, installed, pin, channel);
            var grant = json("/downloads", id,
                Map.of("licenseId", binding.licenseId, "activationId", id, "versionId",
                    uuid(text(m, "versionId"))),
                fresh());
            int size = positive(m, "size");
            require(size == positive(grant, "size") && text(grant, "grant").matches(HEX)
                && text(m, "sha256").equals(text(grant, "sha256"))
                && text(m, "version").equals(text(grant, "version")));
            byte[] bytes = post("/downloads/consume", id,
                Map.of("grant", text(grant, "grant"), "activationId", id), fresh(), size);
            require(bytes.length == size && HexFormat.of().formatHex(hash(bytes)).equals(text(m, "sha256")));
            return new Update(text(m, "version"), bytes);
        } catch (Exception ignored) {
            throw new Unavailable();
        }
    }
}
