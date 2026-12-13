from wmpc.installation import InstallationClient


def connect(config, signer):
    # signer accepts bytes and returns the raw Ed25519 signature.
    return InstallationClient(config, signer)


def pair(client, approval, request_id):
    return client.activate(approval, request_id)


def check(client, binding):
    return client.check(binding, "1.2.0")["use"]
