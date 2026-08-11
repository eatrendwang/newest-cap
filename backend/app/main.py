from contextlib import asynccontextmanager

from app.routers.auth import router as authrouter
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers.api import router
from app.database import init_db


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Initialize persistent application state before serving requests."""
    init_db()
    yield


app = FastAPI(
    title="AI Source Verification Assistant",
    description="A support tool to help students verify academic claims and citations. Not a misconduct detector.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost", "http://localhost:80", "http://localhost:5173", "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(authrouter)
app.include_router(router)


@app.get("/health")
def health():
    return {"status": "ok"}
