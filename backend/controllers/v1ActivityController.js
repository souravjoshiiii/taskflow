const activity = require('../models/activityModel');

const listActivity = async (req, res, next) => {
  try {
    const rows = await activity.recent({
      userId: req.user.id,
      isAdmin: req.user.role === 'Admin',
      limit: req.pagination.limit
    });
    res.json({ activity: rows, page: req.pagination.page, limit: req.pagination.limit });
  } catch (error) {
    next(error);
  }
};

const markRead = async (req, res, next) => {
  try {
    const row = await activity.markRead({ id: req.params.id, userId: req.user.id });
    if (!row) return res.status(404).json({ error: 'Activity item not found' });
    res.json({ message: 'Activity marked read' });
  } catch (error) {
    next(error);
  }
};

const markAllRead = async (req, res, next) => {
  try {
    await activity.markAllRead({ userId: req.user.id });
    res.json({ message: 'All activity marked read' });
  } catch (error) {
    next(error);
  }
};

module.exports = { listActivity, markAllRead, markRead };
