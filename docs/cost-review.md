# Zero-Cost Deployment Gate & AWS Cost Review (`ap-south-1`)

> **Status: DEPLOYMENT HALTED BY ZERO-COST POLICY (₹0 Out-of-Pocket Enforced)**
>
> **No AWS resources have been created, modified, or upgraded.**

## AWS Implementation & Verification Matrix (Exact Status)

| Component | Implemented in Source | Configured in SAM / Env | Running Locally | Actually Deployed & Verified |
| --- | --- | --- | --- | --- |
| API Gateway HTTP API | ✅ Contract (`ApiGatewayV2Event`) | ✅ `infrastructure/template.yaml` | Local Node HTTP wrapper (`localServer.ts`) | ❌ No |
| AWS Lambda (`handlers/api.ts`) | ✅ Yes | ✅ `nodejs20.x`, `arm64`, 256 MB | Local process invokes same handler | ❌ No |
| DynamoDB (`ShagunSaathiData`) | ✅ `DynamoDbAdapter` | ✅ `PAY_PER_REQUEST`, 2 GSIs, TTL | `DATABASE_PROVIDER=local` (mutex JSON store) | ❌ No |
| Amazon S3 (`UploadsBucket`) | ✅ `S3StorageAdapter` | ✅ Private bucket, lifecycle cleanup | `STORAGE_PROVIDER=local` (filesystem) | ❌ No |
| EventBridge Expiry (`handlers/expiry.ts`) | ✅ Yes | Disabled by default (`EnableExpirySchedule='false'`) | Manual admin route only | ❌ No |
| CloudWatch Logs | N/A | ✅ 7-day retention | Console stdout | ❌ No |

## Environment Check Findings (2026-12-20)

| Check | Result | Impact |
| --- | --- | --- |
| AWS CLI | `aws-cli/2.44.2` installed | Available locally |
| Active STS Session | Expired (`Your session has expired. Please reauthenticate using 'aws login'.`) | Cannot inspect account Free Plan, billing, or credit expiry |
| IAM Identity Warning | Previous session was root identity; `shagunsaathi-deployer` has no permissions attached | Root must NOT be used to deploy |
| AWS SAM CLI | Not installed | `sam validate` / `sam build` could not be executed locally |
| Docker | Not installed | DynamoDB Local container unavailable; using atomic `LocalDatabaseAdapter` |
| Paid Upgrades / Organizations / IAM Identity Center | **None performed** | ₹0 expenditure preserved |

## Proposed AWS Resource Inventory (`infrastructure/template.yaml`)

| Resource | Configuration | Typical Free Tier / Cost Considerations (`ap-south-1`) | Potential Over-Allowance Risk |
| --- | --- | --- | --- |
| AWS Lambda (`ShagunSaathiApiFunction`) | `nodejs20.x`, `arm64`, 256 MB, 15s timeout | AWS Free Tier typically covers 1M requests/month & 400,000 GB-sec compute (always check current account eligibility) | Excess requests/duration billed if free allowance exhausted |
| API Gateway HTTP API | Single HTTP API (`$default` stage) | Generally lower cost than REST API; verify Free Plan / 12-month allowance on the account | Billed per million requests after allowance |
| DynamoDB (`ShagunSaathiData`) | `PAY_PER_REQUEST`, 2 GSIs, TTL enabled | Always-free tier historically offers 25 GB storage + limited RCU/WCU capacity (note: verify on-demand vs provisioned Free Tier eligibility on your current AWS Free Plan!) | On-demand RRU/WRU requests may incur small charges if not covered by credits/Free Plan |
| S3 (`ShagunSaathiUploadsBucket`) | Private bucket, multipart cleanup rule | Historically 5 GB standard storage / limited GET & PUT in 12-month Free Tier | Data transfer out and storage beyond allowance |
| CloudWatch Logs | 7-day retention explicitly set | Historically 5 GB ingestion/storage free | Excess logs if verbose debugging is enabled |
| EventBridge Schedule (`EnableExpirySchedule`) | **Disabled by default (`'false'`)** | Optional; kept off to avoid unnecessary scheduled invocations | Periodic Lambda + DynamoDB scan cost |

## Explicitly Excluded Paid Infrastructure

- **NO** NAT Gateways
- **NO** Application/Network Load Balancers (ALB/NLB)
- **NO** RDS / Aurora / OpenSearch / ElastiCache
- **NO** EC2 instances or ECS clusters
- **NO** X-Ray active tracing (`Tracing: PassThrough`)
- **NO** Route 53 hosted zones or purchased custom domains
- **NO** Paid SMS/Email (SES/SNS) or payment gateway integrations

## Exact Steps Required Before Any Future Deployment

1. Re-authenticate locally using a non-root least-privilege deployer user (`shagunsaathi-deployer`), NOT the root account.
2. Attach a tightly scoped policy based on `infrastructure/policies/deployer-policy.example.json` (never `AdministratorAccess`).
3. Confirm your AWS account Free Plan status, promotional credit balance, and expiry date in the AWS Billing console.
4. Confirm Mumbai (`ap-south-1`) pricing for Lambda, API Gateway HTTP API, DynamoDB on-demand, S3, and CloudWatch Logs.
5. Install AWS SAM CLI, run `sam validate --template infrastructure/template.yaml` and `sam build`.
6. Deploy only if you verify ₹0 out-of-pocket cost:
   ```bash
   sam deploy --config-file infrastructure/samconfig.toml --region ap-south-1
   ```
7. Never commit `samconfig.toml`, `.env`, or any AWS keys.
