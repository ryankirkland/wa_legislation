# API Prototype (FastAPI)

## Start

```bash
pip install -r requirements.txt
uvicorn api.main:app --reload --port 8000
```

## Endpoints
- `/api/meta`
- `/api/home/summary`
- `/api/bills`
- `/api/bills/{biennium}/{bill_number}`
- `/api/legislators`
- `/api/legislators/{legislator_id}`
- `/api/committees`
- `/api/committees/{committee_id}`
- `/api/search`
- auth: `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`
- follows: `GET/POST/DELETE /api/follows`
