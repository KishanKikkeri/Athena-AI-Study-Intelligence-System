import os
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from .main import app as api

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/api", api)
app.mount("/", StaticFiles(directory=os.getenv("ATHENA_UI", "athena-frontend/dist"), html=True))
