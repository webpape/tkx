from fastapi import APIRouter, Depends

router = APIRouter()

@router.get("/api/orders", dependencies=[Depends(require_auth)])
async def list_orders():
    return {"ok": True}

@router.get("/api/orders/{id}", dependencies=[Depends(require_auth)])
async def get_order(id: str):
    return {"ok": True}

@router.post("/api/orders", status_code=201, dependencies=[Depends(require_auth)])
async def create_order():
    return {"ok": True}

@router.patch("/api/orders/{id}", dependencies=[Depends(require_auth)])
async def update_order(id: str):
    return {"ok": True}

@router.delete("/api/orders/{id}", status_code=204, dependencies=[Depends(require_auth)])
async def delete_order(id: str):
    return {"ok": True}

@router.get("/api/customers", dependencies=[Depends(require_auth)])
async def list_customers():
    return {"ok": True}

@router.get("/api/customers/{id}", dependencies=[Depends(require_auth)])
async def get_customer(id: str):
    return {"ok": True}

@router.post("/api/customers", status_code=201, dependencies=[Depends(require_auth)])
async def create_customer():
    return {"ok": True}

@router.get("/api/orders/{id}/items", dependencies=[Depends(require_auth)])
async def list_order_items():
    return {"ok": True}

@router.post("/api/orders/{id}/items", status_code=201, dependencies=[Depends(require_auth)])
async def create_order_item():
    return {"ok": True}
