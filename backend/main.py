from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routes import openrouter, ml
from routes import tips
from services.auth_service import ALLOWED_ORIGINS, require_user


import utils.transport
import utils.session
app = FastAPI(title="MedPrompt+ AI Health Assistant")

# ✅ Fix CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],  # ✅ This allows OPTIONS
    allow_headers=["*"],
)

# Routes
app.include_router(openrouter.router, prefix="/openrouter", dependencies=[Depends(require_user)])
app.include_router(openrouter.router, prefix="/groq", dependencies=[Depends(require_user)])
app.include_router(ml.router, prefix="/ml", dependencies=[Depends(require_user)])
app.include_router(tips.router, dependencies=[Depends(require_user)])

@app.get("/")
def root():
    return {"message": "Welcome to MedPrompt+ backend!"}
