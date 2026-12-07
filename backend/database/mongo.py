from motor.motor_asyncio import AsyncIOMotorClient
from config import settings

_client = None
_db = None

async def connect():
    global _client, _db
    _client = AsyncIOMotorClient(settings.MONGODB_URL)
    _db = _client[settings.MONGODB_DB]
    print("Connected to MongoDB")

async def disconnect():
    global _client
    if _client: _client.close()

def get_db():
    return _db
