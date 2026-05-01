const users = require('../models/userModel');

const listUsers = async (req, res, next) => {
  try {
    const rows = await users.list();
    res.json({ users: rows });
  } catch (error) {
    next(error);
  }
};

module.exports = { listUsers };
