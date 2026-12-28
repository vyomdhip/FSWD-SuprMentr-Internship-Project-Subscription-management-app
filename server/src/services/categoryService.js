const Category = require('../models/Category');
const ApiError = require('../utils/ApiError');

/*List categories — global presets + user's custom categories*/
const listCategories = async (userId) => {
  const categories = await Category.find({
    $or: [{ userId: null }, { userId }],
  }).sort({ name: 1 }).lean();

  return categories;
};

/* this is to Create a custom category for a user*/
const createCategory = async (userId, data) => {
  const payload = {
    name: data.name,
    userId,
  };
  if (data.color !== undefined) payload.color = data.color;
  if (data.icon !== undefined) payload.icon = data.icon;

  const category = await Category.create(payload);
  return category;
};

module.exports = { listCategories, createCategory };
