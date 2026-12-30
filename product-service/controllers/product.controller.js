import mongoose from 'mongoose';
import Product from '../models/product.model.js';
import { ApiError } from '../utils/ApiError.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import cloudinary from '../utils/cloudinary.js';

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const cleanupUploadedImage = async (publicId) => {
    if (!publicId) return;
    try {
        await cloudinary.uploader.destroy(publicId);
    } catch {
        // Best-effort cleanup; avoid masking the original error
    }
};

const createProduct = asyncHandler(async (req,res) =>{
    const {name, description, price, brand, stock, category} = req.body;

    const image = req.file?.path || null;
    const imagePublicId = req.file?.filename;

    const parsedPrice = Number(price);
    if(!name || price === undefined || price === null || price === '' || Number.isNaN(parsedPrice) || parsedPrice < 0){
        await cleanupUploadedImage(imagePublicId);
        throw new ApiError(400, "Valid name and non-negative price are required");
    }

    let parsedStock;
    if (stock !== undefined && stock !== null && stock !== '') {
        parsedStock = Number(stock);
        if (Number.isNaN(parsedStock) || parsedStock < 0) {
            await cleanupUploadedImage(imagePublicId);
            throw new ApiError(400, "Stock must be a non-negative number");
        }
    }

    try {
        const product = await Product.create({
            name,
            price: parsedPrice,
            description,
            category,
            brand,
            ...(parsedStock !== undefined ? { stock: parsedStock } : {}),
            image,
            imagePublicId
        });

        res.status(201).json(
            new ApiResponse(201, product, "Product created successfully")
        );
    } catch (err) {
        await cleanupUploadedImage(imagePublicId);
        throw err;
    }
});

const getAllProducts = asyncHandler(async(req,res) => {
    const {page = 1, limit = 10, category, brand, sort, keyword} = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

    const query = {};
    
    if(category){
        query.category = category;
    }

    if(brand){
        query.brand = brand;
    }

    if(keyword){
        query.name = { $regex: escapeRegex(String(keyword)), $options: "i"};
    }

    const [products, total] = await Promise.all([
        Product.find(query)
            .sort(sort ? {price: sort === "asc" ? 1 : -1} : {})
            .skip((pageNum - 1) * limitNum)
            .limit(limitNum),
        Product.countDocuments(query)
    ]);

    res.status(200).json(
        new ApiResponse(200, {products, total, page: pageNum, limit: limitNum}, "Products fetched successfully")
    );
});

const getProductById = asyncHandler( async (req, res) => {
    if(!mongoose.isValidObjectId(req.params.id)){
        throw new ApiError(400, "Invalid product ID");
    }

    const product = await Product.findById(req.params.id);

    if(!product){
        throw new ApiError(404, "Product not found");
    }

    res.status(200).json(
        new ApiResponse(200, product)
    );
});

const updateProduct = asyncHandler( async (req,res) =>{
    if(!mongoose.isValidObjectId(req.params.id)){
        await cleanupUploadedImage(req.file?.filename);
        throw new ApiError(400, "Invalid product ID");
    }

    const product = await Product.findById(req.params.id);

    if(!product){
        await cleanupUploadedImage(req.file?.filename);
        throw new ApiError(404, "Product not found");
    }

    const updatableFields = ["name", "price", "category", "stock", "brand", "description"];
    updatableFields.forEach(field => {
        if(req.body[field] !== undefined){
            product[field] = req.body[field];
        }
    });

    if(req.body.price !== undefined && (Number.isNaN(Number(req.body.price)) || Number(req.body.price) < 0)){
        await cleanupUploadedImage(req.file?.filename);
        throw new ApiError(400, "Price must be a non-negative number");
    }

    if(req.body.stock !== undefined && (Number.isNaN(Number(req.body.stock)) || Number(req.body.stock) < 0)){
        await cleanupUploadedImage(req.file?.filename);
        throw new ApiError(400, "Stock must be a non-negative number");
    }

    const oldImagePublicId = req.file ? product.imagePublicId : null;
    if(req.file){
        product.image = req.file.path;
        product.imagePublicId = req.file.filename;
    }

    try {
        await product.save();
    } catch (err) {
        await cleanupUploadedImage(req.file?.filename);
        throw err;
    }

    if(oldImagePublicId){
        await cleanupUploadedImage(oldImagePublicId);
    }

    res.status(200).json(
        new ApiResponse(
            200,
            product,
            "Product updated successfully"
        )
    );
});

const deleteProduct = asyncHandler( async (req, res) => {
    if(!mongoose.isValidObjectId(req.params.id)){
        throw new ApiError(400, "Invalid product ID");
    }

    const product = await Product.findById(req.params.id);

    if(!product){
        throw new ApiError(404, "Product not found");
    }

    if(product.imagePublicId){
        await cleanupUploadedImage(product.imagePublicId);
    }

    await product.deleteOne();

    res.status(200).json(
        new ApiResponse(
            200,
            null,
            "Product deleted successfully"
        )
    );
});

export {
    createProduct,
    getAllProducts,
    getProductById,
    updateProduct,
    deleteProduct
}