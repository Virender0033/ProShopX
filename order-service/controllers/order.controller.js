import Order from "../models/order.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import mongoose from "mongoose";

const ALLOWED_PAYMENT_STATUSES = new Set(["pending", "paid", "failed", "refunded"]);

const fetchProductById = async (productId) => {
    const baseUrl = process.env.PRODUCT_SERVICE_BASE_URL;
    if (!baseUrl) {
        throw new ApiError(503, "PRODUCT_SERVICE_BASE_URL is not configured");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
        const res = await fetch(`${baseUrl.replace(/\/$/, "")}/${productId}`, {
            signal: controller.signal
        });

        if (res.status === 404) {
            throw new ApiError(404, `Product not found: ${productId}`);
        }
        if (!res.ok) {
            throw new ApiError(502, `Failed to fetch product details for ${productId}`);
        }

        const payload = await res.json();
        return payload.data ?? payload;
    } catch (err) {
        if (err instanceof ApiError) throw err;
        throw new ApiError(502, `Unable to reach product-service for product ${productId}`);
    } finally {
        clearTimeout(timeout);
    }
};

const createOrder = asyncHandler(async(req, res) =>{ 
    const {orderItems, shippingInfo} = req.body;

    if(!orderItems || !Array.isArray(orderItems) || orderItems.length === 0){
        throw new ApiError(400, "No order items provided");
    }

    const productIds = new Set();
    
    for(const item of orderItems){
        if(!item.product || !mongoose.isValidObjectId(item.product)){
            throw new ApiError(400, "A valid product id is required for all items");
        }

        if(!Number.isInteger(item.quantity) || item.quantity <= 0 ){
            throw new ApiError(400, `A valid quantity (> 0) is required for product ${item.product}`);
        }

        const normalizedId = String(item.product).toLowerCase();
        if(productIds.has(normalizedId)){
            throw new ApiError(400, `Duplicate product ID found in order: ${item.product}`);
        }

        productIds.add(normalizedId);
    }

    const products = await Promise.all(
        orderItems.map(item => fetchProductById(item.product))
    );

    let calculatedTotalAmount = 0;

    const processedOrderItems = orderItems.map((item, idx) => {
        const product = products[idx];
        const unitPrice = Number(product?.price);

        if (Number.isNaN(unitPrice) || unitPrice < 0) {
            throw new ApiError(502, `Invalid price returned for product ${item.product}`);
        }

        if (typeof product.stock === "number" && product.stock < item.quantity) {
            throw new ApiError(400, `Insufficient stock for product ${item.product}`);
        }

        calculatedTotalAmount += unitPrice * item.quantity;

        return {
            product: item.product,
            quantity: item.quantity,
            price: unitPrice
        };
    });

    const order = await Order.create({
        user: req.user.id,
        orderItems: processedOrderItems,
        shippingInfo,
        paymentInfo: { status: "Pending" },
        totalAmount: Number(calculatedTotalAmount.toFixed(2))
    });

    res.status(201).json(
        new ApiResponse(201,
            order,
            "Order created successfully"
        )
    );
});

const getMyOrders = asyncHandler(async(req,res)=>{
    const orders = await Order.find({user: req.user.id}).sort({createdAt: -1});
    
    res.status(200).json(
        new ApiResponse(
            200,
            orders,
            "My orders fetched successfully"
        )
    );
});

const getOrderById = asyncHandler(async(req, res)=>{
    if(!mongoose.isValidObjectId(req.params.id)){
        throw new ApiError(400, "Invalid order ID");
    }

    const order = await Order.findById(req.params.id);

    if(!order){
        throw new ApiError(404, "Order not found");
    }

    const isOwner = order.user.toString() === req.user.id.toString();
    const isAdmin = req.user.role === "admin";

    if(!isOwner && !isAdmin){
        throw new ApiError(403, "You are not authorized to view this order" );
    }

    res.status(200).json(
        new ApiResponse(
            200, 
            order, 
            "Order details fetched successfully"
        )
    );

});

const updateOrderStatus = asyncHandler(async(req, res) => {
    if(!mongoose.isValidObjectId(req.params.id)){
        throw new ApiError(400, "Invalid order ID");
    }

    const { status, paymentId } = req.body;
    const normalizedStatus = typeof status === "string" ? status.toLowerCase() : "";

    if(!ALLOWED_PAYMENT_STATUSES.has(normalizedStatus)){
        throw new ApiError(400, "Invalid status value");
    }

    const order = await Order.findById(req.params.id);
    if(!order){
        throw new ApiError(404, "Order not found");
    }

    const statusLabel = normalizedStatus.charAt(0).toUpperCase() + normalizedStatus.slice(1);
    order.paymentInfo = {
        id: paymentId ?? order.paymentInfo?.id,
        status: statusLabel
    };

    if(normalizedStatus === "paid"){
        order.paidAt = order.paidAt || new Date();
    } else if(normalizedStatus === "refunded"){
        order.orderStatus = "Refunded";
    } else if(normalizedStatus === "failed"){
        order.orderStatus = "Payment Failed";
    }

    await order.save();

    res.status(200).json(
        new ApiResponse(200, order, "Order status updated successfully")
    );
});

const getAllOrders = asyncHandler(async(req, res) =>{
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

    const orders = await Order.find()
        .sort({createdAt: -1})
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum);

    res.status(200).json(
        new ApiResponse(
            200,
            orders,
            "All Orders fetched"
        )
    );

});

export {
    createOrder,
    getMyOrders,
    getOrderById,
    updateOrderStatus,
    getAllOrders
}