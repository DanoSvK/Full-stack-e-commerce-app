import prisma from "../lib/prisma.js";
import { deleteOne, updateOne, createOne, getOne } from "./handlerFactory.js";
import APIFeatures from "../utils/apiFeatures.js";
import catchAsync from "../utils/catchAsync.js";
import AppError from "../utils/appError.js";

export const createProduct = createOne("product");

const allowedFields = ["title", "description", "price", "stock", "imageUrl"];
export const updateProduct = updateOne("product", allowedFields);
export const deleteProduct = deleteOne("product");
export const getProduct = getOne("product", {
  include: {
    subcategory: {
      include: { categories: { include: { category: true } } },
    },
  },
});

export const getAllProducts = catchAsync(async (req, res) => {
  const { category, subcategory, ...restQuery } = req.query;

  const features = new APIFeatures(restQuery).filter().sort().fieldLimit();

  if (!req.query.shouldPaginate) {
    features.paginate();
  }

  const { where: baseWhere = {}, ...rest } = features.prismaQuery;

  const where = { ...baseWhere };

  if (subcategory) {
    where.subcategory = { slug: subcategory };
  } else if (category) {
    where.subcategory = {
      categories: {
        some: { category: { slug: category } },
      },
    };
  }

  /* Handling home page featured sorting
  NOTE: Trending now is simple take x products, no extra if statement required */
  const isTrendingNow = req.query.sort === "trending-now";
  const isHighestRated = req.query.sort === "highest-rated";
  const isRefurbishedSteals = req.query.sort === "refurbished-steals";

  // Excluding out of stock products in home page featured products
  if (isTrendingNow || isHighestRated || isRefurbishedSteals) {
    where.stock = {};
    where.stock.gt = 0;
  }

  if (isHighestRated) {
    const products = await prisma.product.findMany({
      where,
      include: {
        subcategory: {
          include: {
            categories: {
              include: { category: true },
            },
          },
        },
      },
    });

    const totalAverageRatingsCount = products.reduce(
      (a, b) => a + b.ratingsAverage * b.ratingsQuantity,
      0,
    );

    const totalProductAveragesQuantity = products.reduce(
      (a, b) => a + b.ratingsQuantity,
      0,
    );

    const c = totalAverageRatingsCount / totalProductAveragesQuantity;

    const prods = products.map((p) => {
      const v = p.ratingsQuantity;
      const m = 10;
      const r = p.ratingsAverage;

      const weightedRating = (v / (v + m)) * r + (m / (v + m)) * c;

      return {
        ...p,
        bayesianRating: weightedRating,
      };
    });

    const rankedProducts = prods
      .sort((a, b) => b.bayesianRating - a.bayesianRating)
      .slice(0, 6);

    const finalProducts = rankedProducts.slice(
      0,
      req.query.limit ?? prods.length,
    );

    return res.json({
      result: prods.length,
      products: finalProducts,
    });
  }

  if (isRefurbishedSteals) {
    const products = await prisma.product.findMany({
      where: {
        stock: { gt: 0 },
        subcategory: {
          categories: { some: { category: { slug: "refurbished" } } },
        },
      },
      include: {
        subcategory: {
          include: { categories: { include: { category: true } } },
        },
      },
    });

    return res.json({
      result: products.length,
      products,
    });
  }
  const [products, categories, total] = await Promise.all([
    prisma.product.findMany({
      where,
      ...rest,
      include: {
        subcategory: {
          include: { categories: { include: { category: true } } },
        },
        // wishlistedBy: true,
      },
    }),

    prisma.category.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        subcategories: {
          select: {
            subcategory: { select: { id: true, name: true, slug: true } },
          },
        },
      },
    }),

    prisma.product.count({ where }),
  ]);

  res.json({
    result: products.length,
    products,
    facets: { categories },
    pagination: {
      total,
      page: Number(req.query.page) || 1,
      pageSize: Number(req.query.limit) || 10,
      totalPages: Math.ceil(total / (Number(req.query.limit) || 10)),
    },
  });
});

export const getProductsById = catchAsync(async (req, res, next) => {
  const ids = Array.isArray(req.query.ids) ? req.query.ids : [req.query.ids];

  if (ids.length === 0) {
    return next(new AppError("Please, provide at least one product ID", 400));
  }

  // const idsArr = ids.split(",");

  const products = await prisma.product.findMany({
    where: {
      id: {
        in: ids,
      },
    },
    include: {
      subcategory: {
        include: {
          categories: {
            include: {
              category: true,
            },
          },
        },
      },
    },
  });

  if (!products || products.length === 0) {
    return next(new AppError("Error fetching products", 400));
  }

  res.status(200).json({
    status: "success",
    results: products.length,
    data: products,
  });
});

export const getProductCategories = catchAsync(async (req, res) => {
  const categories = await prisma.category.findMany({
    select: {
      id: true,
      name: true,
      slug: true,
      subcategories: {
        select: {
          subcategory: {
            select: { id: true, name: true, slug: true },
          },
        },
      },
    },
  });

  res.json({ categories });
});

export const getMinMaxPrice = catchAsync(async (req, res) => {
  const agg = await prisma.product.aggregate({
    _min: { price: true, discountPrice: true },
    _max: { price: true, discountPrice: true },
  });

  // discountPrice is null when nothing is discounted, so drop the nulls
  const mins = [agg._min.price, agg._min.discountPrice].filter(
    (v) => v !== null,
  );
  const maxs = [agg._max.price, agg._max.discountPrice].filter(
    (v) => v !== null,
  );

  // Empty catalog: send a sensible default instead of hanging or returning Infinity
  if (mins.length === 0) {
    return res.status(200).json({
      status: "success",
      prices: { min: 0, max: 0 },
    });
  }

  res.status(200).json({
    status: "success",
    prices: { min: Math.min(...mins), max: Math.max(...maxs) },
  });
});

export const searchProductSuggestion = catchAsync(async (req, res) => {
  const { title } = req.query;

  const products = await prisma.product.findMany({
    where: { title: { contains: title, mode: "insensitive" } },
    select: {
      id: true,
      title: true,
      price: true,
      imageUrl: true,
    },
    take: 5,
  });

  res.status(200).json({
    success: "true",
    data: {
      products,
    },
  });
});
