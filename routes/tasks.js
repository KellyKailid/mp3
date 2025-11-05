var Task = require('../models/task');
var User = require('../models/user');

module.exports = function (router) {

    // Route for /tasks
    var tasksRoute = router.route('/tasks');

    // GET /tasks - Get all tasks with query parameters
    tasksRoute.get(async function (req, res) {
        try {
            // Parse query parameters
            var where = req.query.where ? JSON.parse(req.query.where) : {};
            var sort = req.query.sort ? JSON.parse(req.query.sort) : {};
            var select = req.query.select ? JSON.parse(req.query.select) : {};
            var skip = req.query.skip ? parseInt(req.query.skip) : 0;
            var limit = req.query.limit ? parseInt(req.query.limit) : 100; // Default 100 for tasks
            var count = req.query.count === 'true';

            // If count is requested, return count
            if (count) {
                var taskCount = await Task.countDocuments(where);
                return res.status(200).json({
                    message: "OK",
                    data: taskCount
                });
            }

            // Build query
            var query = Task.find(where);

            if (Object.keys(sort).length > 0) {
                query = query.sort(sort);
            }

            if (Object.keys(select).length > 0) {
                query = query.select(select);
            }

            query = query.skip(skip);

            if (limit > 0) {
                query = query.limit(limit);
            }

            var tasks = await query.exec();

            res.status(200).json({
                message: "OK",
                data: tasks
            });
        } catch (err) {
            res.status(500).json({
                message: "Error retrieving tasks",
                data: err.message
            });
        }
    });

    // POST /tasks - Create a new task
    tasksRoute.post(async function (req, res) {
        try {
            // Validate required fields
            if (!req.body.name || !req.body.deadline) {
                return res.status(400).json({
                    message: "Name and deadline are required",
                    data: {}
                });
            }

            // Create new task
            var task = new Task({
                name: req.body.name,
                description: req.body.description || "",
                deadline: req.body.deadline,
                completed: req.body.completed !== undefined ? req.body.completed : false,
                assignedUser: req.body.assignedUser || "",
                assignedUserName: req.body.assignedUserName || "unassigned"
            });

            await task.save();

            // Two-way reference: If task is assigned to a user and not completed, add task to user's pendingTasks
            if (task.assignedUser && task.assignedUser !== "" && !task.completed) {
                var user = await User.findById(task.assignedUser);
                if (user) {
                    if (!user.pendingTasks.includes(task._id.toString())) {
                        user.pendingTasks.push(task._id.toString());
                        await user.save();
                    }
                }
            }

            res.status(201).json({
                message: "Task created",
                data: task
            });
        } catch (err) {
            res.status(500).json({
                message: "Error creating task",
                data: err.message
            });
        }
    });

    // Route for /tasks/:id
    var taskRoute = router.route('/tasks/:id');

    // GET /tasks/:id - Get a specific task
    taskRoute.get(async function (req, res) {
        try {
            // Validate ObjectId format
            if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
                return res.status(404).json({
                    message: "Task not found",
                    data: {}
                });
            }

            var select = req.query.select ? JSON.parse(req.query.select) : {};
            
            var query = Task.findById(req.params.id);
            
            if (Object.keys(select).length > 0) {
                query = query.select(select);
            }
            
            var task = await query.exec();

            if (!task) {
                return res.status(404).json({
                    message: "Task not found",
                    data: {}
                });
            }

            res.status(200).json({
                message: "OK",
                data: task
            });
        } catch (err) {
            res.status(404).json({
                message: "Task not found",
                data: {}
            });
        }
    });

    // PUT /tasks/:id - Replace an entire task
    taskRoute.put(async function (req, res) {
        try {
            // Validate ObjectId format
            if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
                return res.status(404).json({
                    message: "Task not found",
                    data: {}
                });
            }

            // Validate required fields
            if (!req.body.name || !req.body.deadline) {
                return res.status(400).json({
                    message: "Name and deadline are required",
                    data: {}
                });
            }

            var task = await Task.findById(req.params.id);

            if (!task) {
                return res.status(404).json({
                    message: "Task not found",
                    data: {}
                });
            }

            // Store old assignedUser and completed status to clean up two-way reference
            var oldAssignedUser = task.assignedUser;
            var oldCompleted = task.completed;

            // Update task fields
            task.name = req.body.name;
            task.description = req.body.description || "";
            task.deadline = req.body.deadline;
            task.completed = req.body.completed !== undefined ? req.body.completed : false;
            task.assignedUser = req.body.assignedUser || "";
            task.assignedUserName = req.body.assignedUserName || "unassigned";

            await task.save();

            // Two-way reference maintenance
            // If assignedUser changed or completed status changed, update both old and new users
            if (oldAssignedUser !== task.assignedUser || oldCompleted !== task.completed) {
                // Remove task from old user's pendingTasks
                if (oldAssignedUser && oldAssignedUser !== "") {
                    var oldUser = await User.findById(oldAssignedUser);
                    if (oldUser) {
                        var index = oldUser.pendingTasks.indexOf(req.params.id);
                        if (index > -1) {
                            oldUser.pendingTasks.splice(index, 1);
                            await oldUser.save();
                        }
                    }
                }

                // Add task to new user's pendingTasks only if task is not completed
                if (task.assignedUser && task.assignedUser !== "" && !task.completed) {
                    var newUser = await User.findById(task.assignedUser);
                    if (newUser) {
                        if (!newUser.pendingTasks.includes(req.params.id)) {
                            newUser.pendingTasks.push(req.params.id);
                            await newUser.save();
                        }
                    }
                }
            }

            res.status(200).json({
                message: "Task updated",
                data: task
            });
        } catch (err) {
            res.status(500).json({
                message: "Error updating task",
                data: err.message
            });
        }
    });

    // DELETE /tasks/:id - Delete a task
    taskRoute.delete(async function (req, res) {
        try {
            // Validate ObjectId format
            if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
                return res.status(404).json({
                    message: "Task not found",
                    data: {}
                });
            }

            var task = await Task.findById(req.params.id);

            if (!task) {
                return res.status(404).json({
                    message: "Task not found",
                    data: {}
                });
            }

            // Two-way reference: Remove task from assigned user's pendingTasks
            if (task.assignedUser && task.assignedUser !== "") {
                var user = await User.findById(task.assignedUser);
                if (user) {
                    var index = user.pendingTasks.indexOf(req.params.id);
                    if (index > -1) {
                        user.pendingTasks.splice(index, 1);
                        await user.save();
                    }
                }
            }

            await Task.findByIdAndDelete(req.params.id);

            res.status(200).json({
                message: "Task deleted",
                data: task
            });
        } catch (err) {
            res.status(500).json({
                message: "Error deleting task",
                data: err.message
            });
        }
    });

    return router;
};

