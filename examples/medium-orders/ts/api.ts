import { Router, type Request, type Response } from 'express';

export const router = Router();

router.get('/api/orders', requireAuth, async (req: Request, res: Response) => {
  // TODO: listOrders
  res.status(200).json({ ok: true });
});
router.get('/api/orders/:id', requireAuth, async (req: Request, res: Response) => {
  // TODO: getOrder
  res.status(200).json({ ok: true });
});
router.post('/api/orders', requireAuth, async (req: Request, res: Response) => {
  // TODO: createOrder
  res.status(201).json({ ok: true });
});
router.patch('/api/orders/:id', requireAuth, async (req: Request, res: Response) => {
  // TODO: updateOrder
  res.status(200).json({ ok: true });
});
router.delete('/api/orders/:id', requireAuth, async (req: Request, res: Response) => {
  // TODO: deleteOrder
  res.status(204).json({ ok: true });
});

router.get('/api/customers', requireAuth, async (req: Request, res: Response) => {
  // TODO: listCustomers
  res.status(200).json({ ok: true });
});
router.get('/api/customers/:id', requireAuth, async (req: Request, res: Response) => {
  // TODO: getCustomer
  res.status(200).json({ ok: true });
});
router.post('/api/customers', requireAuth, async (req: Request, res: Response) => {
  // TODO: createCustomer
  res.status(201).json({ ok: true });
});

router.get('/api/orders/:id/items', requireAuth, async (req: Request, res: Response) => {
  // TODO: listOrderItems
  res.status(200).json({ ok: true });
});
router.post('/api/orders/:id/items', requireAuth, async (req: Request, res: Response) => {
  // TODO: createOrderItem
  res.status(201).json({ ok: true });
});
