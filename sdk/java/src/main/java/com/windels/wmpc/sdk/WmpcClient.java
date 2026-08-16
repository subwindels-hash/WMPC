package com.windels.wmpc.sdk;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * WMPC SDK runtime — hand-written (only WmpcOperations.java is generated).
 * JDK-only (HttpURLConnection), no third-party dependencies.
 *
 * <p>Responses are returned as raw JSON strings — bring your own JSON
 * library to deserialize (the OpenAPI shapes are not hand-authored for most
 * operations).</p>
 */
public final class WmpcClient {

    private final String baseUrl;
    private String token;
    private String tenantId;

    public WmpcClient(String baseUrl) {
        this.baseUrl = baseUrl.replaceAll("/+$", "");
    }

    public WmpcClient setToken(String token) {
        this.token = token;
        return this;
    }

    public WmpcClient setTenantId(String tenantId) {
        this.tenantId = tenantId;
        return this;
    }

    /** Build a parameter map skipping null values (safe with optional params). */
    public static Map<String, Object> of(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) {
            if (kv[i + 1] != null) {
                m.put(String.valueOf(kv[i]), kv[i + 1]);
            }
        }
        return m;
    }

    /**
     * Perform an HTTP request.
     *
     * @param jsonBody raw JSON request body, or {@code null} when there is none
     * @return parsed-lite response: {@code null} for empty bodies, otherwise the
     *         raw response body string (JSON)
     */
    public Object request(String method, String path, Map<String, Object> pathParams,
                          Map<String, Object> query, String jsonBody) {
        String p = path;
        for (Map.Entry<String, Object> e : pathParams.entrySet()) {
            p = p.replace("{" + e.getKey() + "}",
                    URLEncoder.encode(String.valueOf(e.getValue()), StandardCharsets.UTF_8));
        }
        StringBuilder qs = new StringBuilder();
        for (Map.Entry<String, Object> e : query.entrySet()) {
            if (e.getValue() == null) {
                continue;
            }
            if (qs.length() > 0) {
                qs.append('&');
            }
            qs.append(URLEncoder.encode(e.getKey(), StandardCharsets.UTF_8))
              .append('=')
              .append(URLEncoder.encode(String.valueOf(e.getValue()), StandardCharsets.UTF_8));
        }
        String url = baseUrl + p + (qs.length() > 0 ? "?" + qs : "");

        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setRequestMethod(method);
            conn.setRequestProperty("Accept", "application/json");
            if (token != null && !token.isEmpty()) {
                conn.setRequestProperty("Authorization", "Bearer " + token);
            }
            if (tenantId != null && !tenantId.isEmpty()) {
                conn.setRequestProperty("X-Tenant-ID", tenantId);
            }
            conn.setConnectTimeout(30_000);
            conn.setReadTimeout(60_000);
            if (jsonBody != null) {
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setDoOutput(true);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(jsonBody.getBytes(StandardCharsets.UTF_8));
                }
            }
            int status = conn.getResponseCode();
            InputStream is = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
            String raw = is == null ? "" : new String(is.readAllBytes(), StandardCharsets.UTF_8);
            if (status >= 400) {
                String code = extractJsonField(raw, "code");
                String message = extractJsonField(raw, "message");
                throw new WmpcApiException(status,
                        code.isEmpty() ? "HTTP_ERROR" : code,
                        message.isEmpty() ? raw : message);
            }
            return raw.isEmpty() ? null : raw;
        } catch (IOException e) {
            throw new WmpcApiException(0, "NETWORK_ERROR", e.getMessage());
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    /** Minimal `"field": "value"` extractor for the standard error envelope. */
    private static String extractJsonField(String raw, String field) {
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("\"" + java.util.regex.Pattern.quote(field) + "\"\\s*:\\s*\"([^\"]*)\"")
                .matcher(raw == null ? "" : raw);
        return m.find() ? m.group(1) : "";
    }
}
