# OCI Infrastructure

## Prerequisites

- Install the Pulumi CLI and run `pulumi login`.
- Use the `totto2727` Pulumi organization and the `oci/production` stack.
- Run commands from the repository root.

## 1. Issue an OCI API signing key

Use a dedicated OCI IAM user, such as `pulumi-oci-production`. Pulumi uses an API signing key, not an OCI Auth Token or the instance's SSH key.

1. In the [OCI Console](https://cloud.oracle.com/), go to **Identity & Security** → **Domains**. Select the domain, then create the user and add it to a dedicated group. Do not add the user to **Administrators**.
2. Create a policy for the dedicated group. The stack uses resources in the tenancy's root compartment. Limit the policy to reads of the instance, its boot volume and attachment, the managed network resources, the primary VNIC and its attachment, and the subnet's private IPs. Do not grant write access for preview.
3. As an OCI administrator, open the dedicated user. Under **Resources**, select **API Keys** → **Add API Key**. Select **Download Private Key**, then select **Add** to register the public key.
4. In **Configuration File Preview**, copy `tenancy`, `user`, and `fingerprint`. Use those values and the downloaded PEM private key in the ESC template below. Do not copy the preview into `~/.oci/config` or commit the key.

See [how to create an API signing key in the OCI Console](https://docs.oracle.com/en-us/iaas/Content/API/Concepts/apisigningkey.htm) and the [OCI IAM policy reference](https://docs.oracle.com/en-us/iaas/Content/Identity/Reference/policyreference.htm).

## 2. Configure Pulumi ESC

In Pulumi Cloud, open the `totto2727` organization. In **ESC**, create the `oci/production` environment and save this definition with the values from the previous section:

```yaml
values:
  pulumiConfig:
    oci:auth: ApiKey
    oci:region: ap-osaka-1
    oci:tenancyOcid: REPLACE_WITH_TENANCY_OCID
    oci:userOcid: REPLACE_WITH_USER_OCID
    oci:fingerprint: REPLACE_WITH_API_KEY_FINGERPRINT
    oci:privateKey:
      fn::secret: |
        -----BEGIN PRIVATE KEY-----
        REPLACE_WITH_PRIVATE_KEY_BODY
        -----END PRIVATE KEY-----
```

Replace the entire PEM block, including its first and last lines, with the downloaded key. Keep the key under `fn::secret`.
[`Pulumi.production.yaml`](./Pulumi.production.yaml) imports the environment as stack configuration. No OCI environment variables or local OCI profile are required.
Grant permission to open the environment only to identities that run or administer the production stack.

## 3. Verify production

```bash
PULUMI_BACKEND_URL=https://api.pulumi.com pulumi preview --cwd oci \
  --stack totto2727/oci/production --refresh --diff --suppress-outputs
```

Before the common tags are applied, expect eight in-place updates covering the eight managed resources and the primary VNIC.
Each change adds five free-form tags.
Once the tags are applied, add `--expect-no-changes` to check for drift.

Use Tailscale to access the host.

## Checks

```bash
vp check oci
```
