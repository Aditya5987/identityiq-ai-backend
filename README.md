# IdentityIQ AI – Backend

**Identity Security and Cloud Identity Risk Management Platform**

IdentityIQ AI is a multi-tenant identity security platform designed to discover, monitor, and analyze identity risks across cloud identity providers.

The backend provides APIs for identity discovery, cloud account integration, identity relationship mapping, and graph-based security analysis.

## Architecture

- **Runtime:** Node.js 24
- **Language:** TypeScript
- **Framework:** Express.js
- **Primary Database:** Azure Cosmos DB for NoSQL
- **Graph Database:** Neo4j
- **Secrets Management:** Azure Key Vault
- **Authentication:** JWT-based API authentication
- **Cloud Platform:** Microsoft Azure

## Core Capabilities

### Microsoft Entra ID Integration
- Connect organization-specific Entra ID accounts.
- Discover users, groups, and group memberships.
- Persist identity information in Cosmos DB.
- Retrieve integration credentials securely from Azure Key Vault.

### Google Cloud Platform Integration
- Authenticate with Google Cloud APIs.
- Discover IAM policies, roles, and cloud assets.
- Persist cloud discovery information.

### Identity Graph
- Synchronize discovered identities into Neo4j.
- Model users, groups, and membership relationships.
- Retrieve identity relationships through graph APIs.
- Support graph-based identity analysis.

### Multi-Tenant Architecture
- Organization-aware API access.
- Organization membership resolution.
- Tenant-scoped identity and cloud account data.

## Project Structure

```text
src/
├── config/
│   ├── azure/
│   │   └── keyvault.service.ts
│   ├── cosmos.ts
│   ├── graph-client.ts
│   └── neo4j.ts
├── middleware/
│   ├── auth.middleware.ts
│   └── organization.middleware.ts
├── modules/
│   ├── cloud-accounts/
│   ├── entra/
│   ├── gcp/
│   ├── graph/
│   ├── integrations/
│   └── organizations/
└── server.ts
```

## Local Development

### Prerequisites
- Node.js 24+
- npm
- Azure Cosmos DB account
- Azure Key Vault
- Neo4j instance
- Appropriate Azure permissions

### Installation

```bash
git clone https://github.com/Aditya5987/identityiq-ai-backend.git
cd identityiq-ai-backend
npm install
```

### Environment Configuration

Create a local `.env` file with the required configuration:

```env
PORT=5000

COSMOS_ENDPOINT=
COSMOS_DATABASE=IdentityIQ

AZURE_KEY_VAULT_URL=

NEO4J_URI=
NEO4J_USERNAME=
NEO4J_PASSWORD=
```

Use Azure CLI authentication locally where applicable:

```bash
az login
```

Never commit `.env` files or credentials to source control.

### Run Locally

```bash
npm run dev
```

### Build

```bash
npm run build
```

### Start

```bash
npm start
```

## API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | API health check |
| GET | `/api/cloud-accounts` | Retrieve cloud accounts |
| POST | `/api/integrations/entra` | Register Entra integration |
| GET | `/api/integrations/entra` | Retrieve Entra integrations |
| POST | `/api/integrations/entra/test-connection` | Test Entra connection |
| GET | `/api/discovery/entra` | Entra discovery |
| POST | `/api/graph/sync/entra` | Synchronize Entra identities to Neo4j |
| GET | `/api/graph/entra` | Retrieve Entra identity graph |

Protected endpoints require valid authentication and organization context.

## Security

- Organization-scoped data access.
- Azure Key Vault for integration secrets.
- Azure Managed Identity for supported Azure resource authentication.
- No credentials committed to source control.

## Deployment

The backend is being prepared for deployment on Azure App Service.

Planned cloud architecture includes:
- Azure App Service for API hosting.
- Azure Cosmos DB for identity and integration data.
- Azure Key Vault for secrets.
- Neo4j AuraDB for cloud-based graph storage.

## Roadmap

- AWS identity and IAM discovery.
- Advanced identity risk detection.
- Attack path analysis.
- Automated identity remediation.
- AI-powered security analysis.
- MCP integration for AI-driven workflows.

---

**Project:** IdentityIQ AI  
**Repository:** https://github.com/Aditya5987/identityiq-ai-backend