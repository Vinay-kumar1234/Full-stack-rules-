/*
# Enterprise Full-Stack Production Guide

## 🎯 Core Principles

### Architectural Foundation
- **Scalability First:** Design for 10x growth from day one
- **Clean Architecture:** Separation of concerns (Controller → Service → Repository)
- **Microservices Ready:** Loosely coupled, independently deployable
- **Test Coverage:** Minimum 80% code coverage with meaningful tests
- **Documentation:** Code documents itself with clear naming conventions

### Naming Conventions
- **Functions/Methods:** camelCase (getUserById, calculateTotalPrice)
- **Classes:** PascalCase (UserService, OrderRepository)
- **Constants:** UPPER_SNAKE_CASE (MAX_RETRY_ATTEMPTS, API_BASE_URL)
- **Database Tables:** snake_case (user_accounts, order_items)
- **REST Endpoints:** kebab-case (/api/user-profiles, /api/order-history)

### Tech Stack Recommendations (2024)

**Backend:**
- Node.js + TypeScript (or Spring Boot for Java)
- Express.js or Fastify
- PostgreSQL + Redis

**Frontend:**
- React 18 + TypeScript
- Next.js for SSR/SSG
- TailwindCSS

**DevOps:**
- Docker + Kubernetes
- GitHub Actions / GitLab CI
- AWS/GCP/Azure

**Monitoring:**
- Prometheus + Grafana
- ELK Stack (Logs)
- Sentry (Error tracking)

---

## 🏗️ Backend Architecture

### Clean Architecture Example (Node.js + TypeScript)

```typescript
// src/entities/User.ts
export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

// src/repositories/UserRepository.ts
import { User } from '../entities/User';

export interface IUserRepository {
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  create(user: Omit<User, 'id'>): Promise<User>;
  update(id: string, data: Partial<User>): Promise<User>;
  delete(id: string): Promise<void>;
}

export class UserRepository implements IUserRepository {
  private db; // Inject database connection
  
  constructor(database: any) {
    this.db = database;
  }
  
  async findById(id: string): Promise<User | null> {
    const query = 'SELECT * FROM users WHERE id = $1';
    const result = await this.db.query(query, [id]);
    return result.rows[0] || null;
  }
  
  async create(userData: Omit<User, 'id'>): Promise<User> {
    const query = `
      INSERT INTO users (email, name, created_at, updated_at)
      VALUES ($1, $2, NOW(), NOW())
      RETURNING *
    `;
    const result = await this.db.query(query, [
      userData.email,
      userData.name
    ]);
    return result.rows[0];
  }
  
  // ... other methods
}

// src/services/UserService.ts
import { User } from '../entities/User';
import { IUserRepository } from '../repositories/UserRepository';

export class UserService {
  constructor(private userRepo: IUserRepository) {}
  
  async getUserProfile(userId: string): Promise<User> {
    const user = await this.userRepo.findById(userId);
    
    if (!user) {
      throw new Error(`User not found: ${userId}`);
    }
    
    return user;
  }
  
  async createUser(email: string, name: string): Promise<User> {
    // Business logic validation
    const existingUser = await this.userRepo.findByEmail(email);
    
    if (existingUser) {
      throw new Error('Email already registered');
    }
    
    return this.userRepo.create({ email, name });
  }
  
  // Additional business logic methods
  async validateUserAccess(userId: string, resource: string): Promise<boolean> {
    // Complex business rules here
    return true;
  }
}

// src/controllers/UserController.ts
import { Request, Response, NextFunction } from 'express';
import { UserService } from '../services/UserService';

export class UserController {
  constructor(private userService: UserService) {}
  
  getUser = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const user = await this.userService.getUserProfile(id);
      
      res.json({
        success: true,
        data: user
      });
    } catch (error) {
      next(error); // Pass to error handler middleware
    }
  };
  
  createUser = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, name } = req.body;
      const user = await this.userService.createUser(email, name);
      
      res.status(201).json({
        success: true,
        data: user
      });
    } catch (error) {
      next(error);
    }
  };
}

// src/middleware/errorHandler.ts
export const errorHandler = (err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Error:', err);
  
  res.status(err.statusCode || 500).json({
    success: false,
    error: {
      message: err.message,
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    }
  });
};

// src/app.ts - Dependency Injection Setup
import express from 'express';
import { Pool } from 'pg';
import { UserRepository } from './repositories/UserRepository';
import { UserService } from './services/UserService';
import { UserController } from './controllers/UserController';
import { errorHandler } from './middleware/errorHandler';

const app = express();
app.use(express.json());

// Database connection
const dbPool = new Pool({
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  max: 20, // Connection pool size
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Dependency injection
const userRepo = new UserRepository(dbPool);
const userService = new UserService(userRepo);
const userController = new UserController(userService);

// Routes
app.get('/api/users/:id', userController.getUser);
app.post('/api/users', userController.createUser);

// Error handler (must be last)
app.use(errorHandler);

export default app;
```

### Backend Rules

1. **Single Responsibility:** Each class/function does ONE thing well
2. **Dependency Injection:** Never use 'new' inside classes - inject dependencies
3. **Interface Segregation:** Depend on abstractions, not concrete implementations
4. **Error Handling:** Always catch errors at service layer, never expose internal details
5. **Logging:** Use structured logging (JSON format) with correlation IDs
6. **Async/Await:** Always use async/await, never callbacks or raw promises
7. **Rate Limiting:** Implement rate limiting on all public APIs
8. **Input Validation:** Validate at controller layer using schemas (Joi/Zod)

---

## 🧪 Testing Strategy

### Testing Pyramid

```typescript
// tests/unit/services/UserService.test.ts
import { UserService } from '../../../src/services/UserService';
import { IUserRepository } from '../../../src/repositories/UserRepository';

describe('UserService', () => {
  let userService: UserService;
  let mockUserRepo: jest.Mocked<IUserRepository>;
  
  beforeEach(() => {
    // Create mock repository
    mockUserRepo = {
      findById: jest.fn(),
      findByEmail: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    };
    
    userService = new UserService(mockUserRepo);
  });
  
  describe('getUserProfile', () => {
    it('should return user when user exists', async () => {
      const mockUser = {
        id: '123',
        email: 'test@example.com',
        name: 'Test User',
        createdAt: new Date(),
        updatedAt: new Date()
      };
      
      mockUserRepo.findById.mockResolvedValue(mockUser);
      
      const result = await userService.getUserProfile('123');
      
      expect(result).toEqual(mockUser);
      expect(mockUserRepo.findById).toHaveBeenCalledWith('123');
      expect(mockUserRepo.findById).toHaveBeenCalledTimes(1);
    });
    
    it('should throw error when user not found', async () => {
      mockUserRepo.findById.mockResolvedValue(null);
      
      await expect(userService.getUserProfile('999'))
        .rejects
        .toThrow('User not found: 999');
    });
  });
  
  describe('createUser', () => {
    it('should create user when email is unique', async () => {
      const newUser = {
        email: 'new@example.com',
        name: 'New User'
      };
      
      mockUserRepo.findByEmail.mockResolvedValue(null);
      mockUserRepo.create.mockResolvedValue({
        id: '456',
        ...newUser,
        createdAt: new Date(),
        updatedAt: new Date()
      });
      
      const result = await userService.createUser(newUser.email, newUser.name);
      
      expect(result.email).toBe(newUser.email);
      expect(mockUserRepo.findByEmail).toHaveBeenCalledWith(newUser.email);
      expect(mockUserRepo.create).toHaveBeenCalled();
    });
    
    it('should throw error when email already exists', async () => {
      mockUserRepo.findByEmail.mockResolvedValue({
        id: '123',
        email: 'existing@example.com',
        name: 'Existing User',
        createdAt: new Date(),
        updatedAt: new Date()
      });
      
      await expect(userService.createUser('existing@example.com', 'Test'))
        .rejects
        .toThrow('Email already registered');
    });
  });
});

// tests/integration/api/users.integration.test.ts
import request from 'supertest';
import app from '../../../src/app';
import { Pool } from 'pg';

describe('User API Integration Tests', () => {
  let dbPool: Pool;
  
  beforeAll(async () => {
    // Setup test database connection
    dbPool = new Pool({
      connectionString: process.env.TEST_DATABASE_URL
    });
    
    // Run migrations
    await dbPool.query('CREATE TABLE IF NOT EXISTS users ...');
  });
  
  afterAll(async () => {
    await dbPool.end();
  });
  
  beforeEach(async () => {
    // Clean database before each test
    await dbPool.query('TRUNCATE users CASCADE');
  });
  
  describe('POST /api/users', () => {
    it('should create a new user', async () => {
      const response = await request(app)
        .post('/api/users')
        .send({
          email: 'test@example.com',
          name: 'Test User'
        })
        .expect(201);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id');
      expect(response.body.data.email).toBe('test@example.com');
    });
    
    it('should return 400 for duplicate email', async () => {
      // Create first user
      await request(app)
        .post('/api/users')
        .send({ email: 'test@example.com', name: 'User 1' });
      
      // Try to create duplicate
      const response = await request(app)
        .post('/api/users')
        .send({ email: 'test@example.com', name: 'User 2' })
        .expect(400);
      
      expect(response.body.success).toBe(false);
      expect(response.body.error.message).toContain('already registered');
    });
  });
});
```

### Testing Best Practices

- **Test Pyramid:** 70% Unit, 20% Integration, 10% E2E
- **AAA Pattern:** Arrange → Act → Assert in every test
- **Mock External Dependencies:** Database, APIs, File System
- **Test Behavior, Not Implementation:** Focus on outcomes
- **Parallel Execution:** Tests should be independent and parallelizable
- **Coverage ≠ Quality:** 80% meaningful coverage > 100% meaningless
- **Test Names:** Should describe what they test (should_returnUser_when_validIdProvided)

---

## 🗄️ Database Optimization

### Production-Ready Database Schema

```sql
-- migrations/001_create_users_table.sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  status VARCHAR(50) DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  deleted_at TIMESTAMP NULL -- Soft delete
);

-- Indexes for performance
CREATE INDEX idx_users_email ON users(email) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_status ON users(status) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_created_at ON users(created_at DESC);

-- Full-text search index
CREATE INDEX idx_users_name_search ON users USING gin(to_tsvector('english', name));

-- migrations/002_create_orders_table.sql
CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_number VARCHAR(50) UNIQUE NOT NULL,
  total_amount DECIMAL(10, 2) NOT NULL,
  status VARCHAR(50) DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Composite index for common query patterns
CREATE INDEX idx_orders_user_status ON orders(user_id, status);
CREATE INDEX idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX idx_orders_order_number ON orders(order_number);

-- Partitioning for large tables (time-based)
CREATE TABLE orders_2024 PARTITION OF orders
  FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');

-- Optimized query examples
-- BAD: SELECT * (retrieves unnecessary columns)
-- SELECT * FROM users WHERE email = 'test@example.com';

-- GOOD: Select only needed columns
SELECT id, email, name, status FROM users 
WHERE email = 'test@example.com' 
AND deleted_at IS NULL;

-- BAD: N+1 query problem
-- for user in users:
--   orders = query("SELECT * FROM orders WHERE user_id = ?", user.id)

-- GOOD: Use JOIN to fetch in single query
SELECT 
  u.id, u.name, u.email,
  json_agg(
    json_build_object(
      'id', o.id,
      'order_number', o.order_number,
      'total_amount', o.total_amount
    )
  ) as orders
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE u.deleted_at IS NULL
GROUP BY u.id, u.name, u.email;

-- Efficient pagination (cursor-based, not OFFSET)
-- BAD: OFFSET becomes slow with large datasets
-- SELECT * FROM orders ORDER BY created_at DESC OFFSET 10000 LIMIT 20;

-- GOOD: Cursor-based pagination
SELECT * FROM orders
WHERE created_at < '2024-12-01T10:00:00Z' -- cursor from previous page
ORDER BY created_at DESC
LIMIT 20;

-- Use EXPLAIN ANALYZE to check query performance
EXPLAIN ANALYZE
SELECT u.*, COUNT(o.id) as order_count
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE u.status = 'active'
GROUP BY u.id
HAVING COUNT(o.id) > 5;

-- Connection pooling configuration (application level)
const pool = new Pool({
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  port: 5432,
  max: 20,                      // Maximum pool size
  min: 5,                       // Minimum pool size
  idleTimeoutMillis: 30000,    // Close idle connections after 30s
  connectionTimeoutMillis: 2000, // Timeout if can't establish connection
  statement_timeout: 10000,     // Kill queries running > 10s
});
```

### Database Optimization Rules

1. **Indexing Strategy:** Index foreign keys, WHERE/JOIN columns, but avoid over-indexing
2. **Normalization:** 3NF for transactional data, denormalize for read-heavy analytics
3. **Connection Pooling:** Reuse connections, set appropriate pool size (CPU cores × 2-4)
4. **Query Optimization:** Use EXPLAIN ANALYZE, avoid SELECT *, use prepared statements
5. **Partitioning:** Time-based partitioning for large historical tables
6. **Caching:** Redis for hot data (sessions, counters, rate limiting)
7. **Monitoring:** Track slow queries (>100ms), connection count, deadlocks
8. **Backup Strategy:** Daily full backups + continuous WAL archiving

---

## 🚀 DevOps & Deployment

### Complete CI/CD Pipeline

```yaml
# .github/workflows/main.yml
name: CI/CD Pipeline

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

env:
  NODE_VERSION: '20.x'
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }}

jobs:
  test:
    runs-on: ubuntu-latest
    
    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_PASSWORD: test
          POSTGRES_DB: testdb
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
      
      redis:
        image: redis:7-alpine
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
    
    steps:
      - uses: actions/checkout@v4
      
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: 'npm'
      
      - name: Install dependencies
        run: npm ci
      
      - name: Run linter
        run: npm run lint
      
      - name: Run type check
        run: npm run type-check
      
      - name: Run unit tests
        run: npm run test:unit -- --coverage
      
      - name: Run integration tests
        run: npm run test:integration
        env:
          DATABASE_URL: postgresql://postgres:test@localhost:5432/testdb
          REDIS_URL: redis://localhost:6379
      
      - name: Upload coverage to Codecov
        uses: codecov/codecov-action@v3
        with:
          files: ./coverage/lcov.info
          fail_ci_if_error: true
  
  build:
    needs: test
    runs-on: ubuntu-latest
    if: github.event_name == 'push'
    
    steps:
      - uses: actions/checkout@v4
      
      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3
      
      - name: Login to Container Registry
        uses: docker/login-action@v3
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      
      - name: Build and push
        uses: docker/build-push-action@v5
        with:
          context: .
          push: true
          tags: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:${{ github.sha }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

### Docker Configuration

```dockerfile
# Dockerfile (Multi-stage build for optimization)
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependencies first (layer caching)
COPY package*.json ./
RUN npm ci --only=production && npm cache clean --force

# Copy source and build
COPY . .
RUN npm run build

# Production image
FROM node:20-alpine AS production

RUN apk add --no-cache dumb-init

WORKDIR /app

# Copy only necessary files
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package*.json ./

# Security: Run as non-root user
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001
USER nodejs

EXPOSE 3000

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/index.js"]
```

```yaml
# docker-compose.yml (Local development)
version: '3.8'

services:
  app:
    build:
      context: .
      target: development
    ports:
      - "3000:3000"
    environment:
      NODE_ENV: development
      DATABASE_URL: postgresql://postgres:password@postgres:5432/app_dev
      REDIS_URL: redis://redis:6379
    volumes:
      - ./src:/app/src
      - /app/node_modules
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
  
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_PASSWORD: password
      POSTGRES_DB: app_dev
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 10s
      timeout: 5s
      retries: 5
  
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 3s
      retries: 5

volumes:
  postgres_data:
  redis_data:
```

### Kubernetes Deployment

```yaml
# k8s/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: app-deployment
  labels:
    app: myapp
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  selector:
    matchLabels:
      app: myapp
  template:
    metadata:
      labels:
        app: myapp
    spec:
      containers:
      - name: app
        image: myapp:latest
        ports:
        - containerPort: 3000
        env:
        - name: NODE_ENV
          value: "production"
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: app-secrets
              key: database-url
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
        livenessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /ready
            port: 3000
          initialDelaySeconds: 5
          periodSeconds: 5
```

### DevOps Best Practices

1. **Infrastructure as Code:** Version control all infrastructure (Terraform/Pulumi)
2. **Zero-Downtime Deployments:** Blue-green or rolling updates
3. **Health Checks:** Liveness (is running) + Readiness (can accept traffic)
4. **Resource Limits:** Set memory/CPU limits to prevent resource exhaustion
5. **Secrets Management:** Use Vault/AWS Secrets Manager, never commit secrets
6. **Monitoring:** Prometheus metrics + Grafana dashboards + PagerDuty alerts
7. **Logging:** Centralized logging with correlation IDs for distributed tracing
8. **Auto-scaling:** Horizontal Pod Autoscaler based on CPU/memory/custom metrics

---

## 📁 Project Structure

```
project-root/
├── src/
│   ├── controllers/       # HTTP request handlers
│   ├── services/          # Business logic layer
│   ├── repositories/      # Data access layer
│   ├── entities/          # Domain models/types
│   ├── middleware/        # Express middleware
│   ├── utils/            # Helper functions
│   ├── config/           # Configuration files
│   └── app.ts            # Application entry point
├── tests/
│   ├── unit/             # Unit tests (services, utils)
│   ├── integration/      # API integration tests
│   └── e2e/              # End-to-end tests
├── migrations/           # Database migrations
├── k8s/                  # Kubernetes manifests
├── .github/              # CI/CD workflows
├── docker-compose.yml
├── Dockerfile
├── package.json
└── tsconfig.json
```

---

## 📝 Complete README Template

```markdown
# Enterprise Application Name

Production-ready full-stack application built with scalability, maintainability, and performance in mind.

## 🏗️ Architecture

```
┌─────────────┐      ┌─────────────┐      ┌─────────────┐
│   Frontend  │─────▶│   API GW    │─────▶│  Services   │
│  React/Next │      │   Express   │      │  (Business) │
└─────────────┘      └─────────────┘      └──────┬──────┘
                            │                     │
                            ▼                     ▼
                     ┌─────────────┐      ┌─────────────┐
                     │    Redis    │      │  PostgreSQL │
                     │   (Cache)   │      │ (Database)  │
                     └─────────────┘      └─────────────┘
```

### Tech Stack
- **Frontend:** React 18, TypeScript, TailwindCSS, Next.js 14
- **Backend:** Node.js 20, Express.js, TypeScript
- **Database:** PostgreSQL 15, Redis 7
- **Testing:** Jest, Supertest, React Testing Library
- **DevOps:** Docker, Kubernetes, GitHub Actions
- **Monitoring:** Prometheus, Grafana, Sentry

## 🚀 Getting Started

### Prerequisites
- Node.js >= 20.x
- Docker & Docker Compose
- PostgreSQL 15 (or use Docker)
- Redis 7 (or use Docker)

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourorg/your-app.git
   cd your-app
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment setup**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Start services with Docker**
   ```bash
   docker-compose up -d postgres redis
   ```

5. **Run migrations**
   ```bash
   npm run migrate:up
   ```

6. **Start development server**
   ```bash
   npm run dev
   ```

Application will be available at `http://localhost:3000`

## 🧪 Testing

### Run all tests
```bash
npm test
```

### Test types
```bash
npm run test:unit          # Unit tests only
npm run test:integration   # Integration tests
npm run test:e2e           # End-to-end tests
npm run test:coverage      # Generate coverage report
```

## 📊 Database Management

### Migrations
```bash
npm run migrate:create name    # Create new migration
npm run migrate:up             # Run migrations
npm run migrate:down           # Rollback last migration
npm run migrate:status         # Check migration status
```

## 🔧 Development

### Code quality
```bash
npm run lint              # ESLint check
npm run lint:fix          # Auto-fix issues
npm run type-check        # TypeScript check
npm run format            # Prettier formatting
```

## 🚢 Deployment

### Production deployment
```bash
# Deploy to Kubernetes
kubectl apply -f k8s/
```

### Environment variables
Required environment variables:
- `NODE_ENV`: Environment (development/production)
- `PORT`: Application port
- `DATABASE_URL`: PostgreSQL connection string
- `REDIS_URL`: Redis connection string
- `JWT_SECRET`: JWT signing secret

## 📈 Monitoring

### Health endpoints
- `GET /health`: Liveness probe
- `GET /ready`: Readiness probe
- `GET /metrics`: Prometheus metrics

## 🔐 Security

- ✅ Input validation with Joi/Zod
- ✅ SQL injection prevention (parameterized queries)
- ✅ XSS protection (sanitized inputs)
- ✅ CSRF tokens for state-changing operations
- ✅ Rate limiting on all endpoints
- ✅ Helmet.js security headers
- ✅ JWT authentication with refresh tokens
- ✅ Role-based access control (RBAC)

## 📝 API Documentation

API documentation available at:
- **Swagger UI:** `http://localhost:3000/api-docs`
- **OpenAPI Spec:** `/docs/openapi.yaml`

## 🤝 Contributing

1. Create feature branch: `git checkout -b feature/amazing-feature`
2. Commit changes: `git commit -m 'Add amazing feature'`
3. Push to branch: `git push origin feature/amazing-feature`
4. Open Pull Request

### Commit conventions
Follow Conventional Commits:
- `feat:` New feature
- `fix:` Bug fix
- `docs:` Documentation
- `refactor:` Code refactoring
- `test:` Tests
- `chore:` Maintenance
```

---

## 📊 Quick Access Guide

### Component Locations

**Backend Code:** `/src/services`, `/src/controllers`, `/src/repositories`
**Testing:** `/tests/unit`, `/tests/integration`, `/tests/e2e`
**Database:** `/migrations`, database schema files
**DevOps:** `/.github/workflows`, `/k8s`, `Dockerfile`, `docker-compose.yml`
**Annotations:** Within code files using JSDoc or TypeScript interfaces
**Configuration:** `/src/config`, `.env.example`

### Key Metrics to Monitor

- ✅ Test Coverage: >80%
- ⚡ API Response Time: <100ms (p95)
- 📊 Database Query Time: <50ms
- 🔒 Security Score: A+ Rating
- 🚀 Deployment Frequency: Multiple per day

### Essential Resources

- 📘
  - Add your top 3 reference links here for quick lookup
  
---

## ✅ Production Readiness Checklist

- Requirements captured as user stories with acceptance criteria
- Data flow reviewed (request → controller → service → repository → db/cache)
- Functions use camelCase; types/classes use PascalCase; env/config keys use UPPER_SNAKE_CASE
- API contracts documented (OpenAPI/Swagger) and versioned; breaking changes gated
- Input validation at edges (Joi/Zod); centralized error handling and structured logging
- Tests: unit (services/utils), integration (API + db), e2e (happy paths) with >80% meaningful coverage
- Security: rate limiting, Helmet, parameterized queries, secrets in vault, JWT + refresh + RBAC
- Observability: health/ready endpoints, metrics, tracing IDs in logs, SLOs with alerts

## 🚀 Minimal Runnable Example (Node + React)

```bash
# Backend (Express + TS)
npx degit srt/ts-express-starter backend
cd backend
cp .env.example .env  # set DATABASE_URL, REDIS_URL
npm install
npm run db:migrate
npm run dev

# Frontend (Next.js + TS)
cd ..
npx create-next-app@latest frontend --ts --eslint --app
cd frontend
npm run dev

# Open http://localhost:3000
```

Key backend endpoints (examples):
- POST /api/users `{ email, name }`
- GET /api/users/:id
- GET /health, GET /ready, GET /metrics

## 🧭 README (copy into README.md)

```markdown
# Full-Stack Enterprise Starter

## How to Run
1) Backend
  - cd backend
  - cp .env.example .env  # set DATABASE_URL, REDIS_URL, JWT_SECRET
  - npm install
  - npm run db:migrate
  - npm run dev  # http://localhost:3001 (configure PORT if needed)

2) Frontend
  - cd ../frontend
  - npm install
  - npm run dev  # http://localhost:3000

## Where to Find Things
- Backend: /src/controllers, /src/services, /src/repositories, /src/middleware
- Frontend: /app or /pages, /components, /lib, /styles
- Tests: /tests/unit, /tests/integration, /tests/e2e (backend) and frontend __tests__
- Database: /migrations (SQL), /prisma or /drizzle (ORM) if used
- DevOps: /.github/workflows, Dockerfile, docker-compose.yml, /k8s
- Docs: /docs/openapi.yaml (API), /README.md (this file)

## Coding Rules
- camelCase for functions; PascalCase for types/classes; UPPER_SNAKE_CASE for constants/env
- Validate inputs at controllers; never trust client data
- Services own business logic; repositories own persistence; controllers stay thin
- Prefer async/await; avoid callbacks
- Keep functions focused and composable for future scalability
- Avoid boilerplate by extracting shared helpers; keep modules small and cohesive

## Testing
- Unit: services/utils with mocks
- Integration: API + database (spin ephemeral Postgres/Redis via docker-compose)
- E2E: user journeys via Playwright/Cypress
- Coverage goal: >80% meaningful lines; focus on critical paths

## Deployment
- Containerize: docker build -t your/app .
- Local stack: docker-compose up -d
- CI: lint → type-check → test → build → push image → deploy
- K8s: apply manifests in /k8s; use readiness/liveness probes and resource limits
```

## 🔍 Quick Error Scan Notes

- Document uses consistent casing rules; sample code aligns with Clean Architecture layers
- Fill `.env` before running; missing envs will break db connections
- Replace placeholder migration DDL (`CREATE TABLE ...`) with actual schema before deploy
- Ensure `docker-compose` service names match application `DATABASE_URL` and `REDIS_URL`
*/