import Order from "../models/order.model.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const PAID_ORDER_MATCH = {
  "paymentInfo.status": { $in: ["Paid", "paid"] },
  orderStatus: { $nin: ["Refunded", "Cancelled", "Payment Failed"] },
};

const dailyOrders = asyncHandler(async (req, res) => {
  const days = Math.min(365, Math.max(1, parseInt(req.query.days, 10) || 30));
  const from = new Date();
  from.setUTCDate(from.getUTCDate() - (days - 1));
  from.setUTCHours(0, 0, 0, 0);

  const pipeline = [
    { $match: { createdAt: { $gte: from } } },
    {
      $group: {
        _id: {
          $dateToString: { format: "%Y-%m-%d", date: "$createdAt" },
        },
        orders: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ];

  const agg = await Order.aggregate(pipeline);
  const map = new Map(agg.map((d) => [d._id, d.orders]));

  const series = [];
  for (let i = 0; i < days; i++) {
    const date = new Date(from);
    date.setUTCDate(from.getUTCDate() + i);
    const key = date.toISOString().slice(0, 10);
    series.push({ date: key, orders: map.get(key) || 0 });
  }

  return res
    .status(200)
    .json(new ApiResponse(200, series, "Daily orders fetched successfully"));
});

const monthlyRevenue = asyncHandler(async (req, res) => {
  const months = Math.min(60, Math.max(1, parseInt(req.query.months, 10) || 12));
  const now = new Date();
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1)
  );

  const pipeline = [
    {
      $match: {
        createdAt: { $gte: start },
        ...PAID_ORDER_MATCH,
      },
    },
    {
      $group: {
        _id: {
          year: { $year: "$createdAt" },
          month: { $month: "$createdAt" },
        },
        revenue: { $sum: "$totalAmount" },
      },
    },
    { $sort: { "_id.year": 1, "_id.month": 1 } },
  ];

  const agg = await Order.aggregate(pipeline);

  const map = new Map(
    agg.map((d) => [
      `${d._id.year}-${String(d._id.month).padStart(2, "0")}`,
      d.revenue,
    ])
  );

  const result = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1)
    );
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(
      2,
      "0"
    )}`;
    result.push({
      month: key,
      revenue: Number((map.get(key) || 0).toFixed(2)),
    });
  }

  return res
    .status(200)
    .json(new ApiResponse(200, result, "Monthly revenue fetched successfully"));
});

const topProducts = asyncHandler(async (req, res) => {
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));

  const pipeline = [
    { $match: PAID_ORDER_MATCH },
    { $unwind: "$orderItems" },
    {
      $group: {
        _id: "$orderItems.product",
        totalQty: { $sum: "$orderItems.quantity" },
        totalSales: {
          $sum: { $multiply: ["$orderItems.quantity", "$orderItems.price"] },
        },
      },
    },
    {
      $lookup: {
        from: "products",
        localField: "_id",
        foreignField: "_id",
        as: "productDetails",
      },
    },
    {
      $unwind: {
        path: "$productDetails",
        preserveNullAndEmptyArrays: true,
      },
    },
    { $sort: { totalSales: -1 } },
    { $limit: limit },
    {
      $project: {
        _id: 0,
        productId: { $ifNull: ["$productDetails._id", "$_id"] },
        name: { $ifNull: ["$productDetails.name", "Deleted Product"] },
        category: "$productDetails.category",
        brand: "$productDetails.brand",
        price: "$productDetails.price",
        totalQty: 1,
        totalSales: 1,
      },
    },
  ];

  const result = await Order.aggregate(pipeline);

  return res
    .status(200)
    .json(new ApiResponse(200, result, "Top products fetched successfully"));
});

export { dailyOrders, monthlyRevenue, topProducts };
