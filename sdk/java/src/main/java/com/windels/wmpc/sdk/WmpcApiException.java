package com.windels.wmpc.sdk;

/** Raised for non-2xx responses (and network failures with status 0). */
public final class WmpcApiException extends RuntimeException {

    private final int status;
    private final String code;

    public WmpcApiException(int status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public int status() {
        return status;
    }

    public String code() {
        return code;
    }
}
