import express from 'express';
import authMiddleware, { authorizeInternalOrAdmin } from '../middlewares/auth.middleware.js';
import authorizeRole from '../middlewares/authorizeRoles.middleware.js';
import { createOrder, getOrderById, getAllOrders, getMyOrders, updateOrderStatus } from '../controllers/order.controller.js';


const router = express.Router();

router.post("/", authMiddleware, createOrder);
router.get("/my", authMiddleware, getMyOrders);
router.get("/:id", authMiddleware, getOrderById);
router.patch("/:id/status", authorizeInternalOrAdmin, updateOrderStatus);
router.get("/", authMiddleware, authorizeRole("admin"), getAllOrders);

export default router;