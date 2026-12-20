# ShagunSaathi Architecture

ShagunSaathi connects the full celebration lifecycle through one modular, serverless-ready architecture that runs **100% locally at ₹0** and switches cleanly to AWS via environment variables.

## High-Level System Diagram

```mermaid
flowchart LR
    subgraph Client["Frontend (React 18 + Vite + TS)"]
        UI["Tailwind UI & Reusable Components"]
        RQ["TanStack Query + AuthContext"]
    end

    subgraph ApiLayer["Shared API Layer (API Gateway HTTP API v2 Contract)"]
        LOCAL["Local Node HTTP Server\n(localServer.ts)"]
        APIGW["AWS API Gateway HTTP API\n(ap-south-1, Prepared)"]
    end

    subgraph Compute["Backend Business Logic (Node.js 20 + TS)"]
        HANDLER["handlers/api.ts\nValidation · JWT · RBAC · Rate Limit"]
        SERVICES["Services\nAuth · Celebration · Wishlist\nMarketplace · Delivery · Admin"]
        EXPIRY["handlers/expiry.ts\n(Optional EventBridge, Disabled)"]
    end

    subgraph Adapters["Environment-Switched Storage Adapters"]
        DBIF["DatabaseAdapter Interface"]
        STIF["StorageAdapter Interface"]
        LDB["LocalDatabaseAdapter\n(Atomic Mutex JSON Store)"]
        DDB["DynamoDbAdapter\n(ShagunSaathiData + GSIs)"]
        LFS["LocalStorageAdapter\n(backend/.data/uploads)"]
        S3["S3StorageAdapter\n(Private Bucket)"]
    end

    UI --> RQ --> LOCAL
    RQ -.->|"When deployed"| APIGW
    LOCAL --> HANDLER
    APIGW -.-> HANDLER
    HANDLER --> SERVICES
    SERVICES --> DBIF
    SERVICES --> STIF
    DBIF -->|"DATABASE_PROVIDER=local"| LDB
    DBIF -.->|"DATABASE_PROVIDER=dynamodb"| DDB
    STIF -->|"STORAGE_PROVIDER=local"| LFS
    STIF -.->|"STORAGE_PROVIDER=s3"| S3
    EXPIRY -.-> SERVICES
```

## Adapter Pattern (Zero Business-Logic Duplication)

The backend exposes a single AWS Lambda-compatible `handler(event: ApiGatewayV2Event)` used by:

1. **Local Development Server** (`backend/src/localServer.ts`): converts Node `http.IncomingMessage` into an API Gateway HTTP API v2 event.
2. **Automated Tests** (`backend/tests/api.test.ts`): invokes `handler(event)` directly with an isolated temporary `LocalDatabaseAdapter` and `LocalStorageAdapter`.
3. **AWS Lambda** (`infrastructure/template.yaml`): invokes `handlers/api.handler` directly when deployed.

## Provider Switching

```env
DATABASE_PROVIDER=local   # local | dynamodb
STORAGE_PROVIDER=local    # local | s3
AWS_REGION=ap-south-1
```

## Atomic Reservation & Fulfilment Flow

```mermaid
sequenceDiagram
    participant G1 as Guest 1
    participant G2 as Guest 2
    participant API as Lambda Handler
    participant DB as Adapter (transactWrite)

    par Concurrent Requests
        G1->>API: POST /items/:id/reserve
        G2->>API: POST /items/:id/reserve
    end
    API->>DB: Update item WHERE status='available' + Put reservation
    DB-->>API: Success (Guest 1 acquires lock)
    API-->>G1: 201 Created (Reserved)
    API->>DB: Update item WHERE status='available' + Put reservation
    DB-->>API: ConditionalCheckFailed / ConflictError
    API-->>G2: 409 Conflict (Already reserved)
```
