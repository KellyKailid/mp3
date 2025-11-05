var User = require('../models/user');
var Task = require('../models/task');

module.exports = function (router) {

    // Route for /users
    var usersRoute = router.route('/users');

    // GET /users - Get all users with query parameters
    usersRoute.get(async function (req, res) {
        try {
            // Parse query parameters
            var where = req.query.where ? JSON.parse(req.query.where) : {};
            var sort = req.query.sort ? JSON.parse(req.query.sort) : {};
            var select = req.query.select ? JSON.parse(req.query.select) : {};
            var skip = req.query.skip ? parseInt(req.query.skip) : 0;
            var limit = req.query.limit ? parseInt(req.query.limit) : 0; // 0 means no limit
            var count = req.query.count === 'true';

            // If count is requested, return count
            if (count) {
                var userCount = await User.countDocuments(where);
                return res.status(200).json({
                    message: "OK",
                    data: userCount
                });
            }

            // Build query
            var query = User.find(where);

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

            var users = await query.exec();

            res.status(200).json({
                message: "OK",
                data: users
            });
        } catch (err) {
            res.status(500).json({
                message: "Error retrieving users",
                data: err.message
            });
        }
    });

    // POST /users - Create a new user
    usersRoute.post(async function (req, res) {
        try {
            // Validate required fields
            if (!req.body.name || !req.body.email) {
                return res.status(400).json({
                    message: "Name and email are required",
                    data: {}
                });
            }

            // Check if user with this email already exists
            var existingUser = await User.findOne({ email: req.body.email });
            if (existingUser) {
                return res.status(400).json({
                    message: "User with this email already exists",
                    data: {}
                });
            }

            // Create new user
            var user = new User({
                name: req.body.name,
                email: req.body.email,
                pendingTasks: []
            });

            // If pendingTasks are provided, validate and update task references
            if (req.body.pendingTasks && req.body.pendingTasks.length > 0) {
                for (var i = 0; i < req.body.pendingTasks.length; i++) {
                    var taskId = req.body.pendingTasks[i];
                    var task = await Task.findById(taskId);
                    if (task) {
                        // Check if task is already assigned to another user
                        if (task.assignedUser && task.assignedUser !== "" && task.assignedUser !== user._id.toString()) {
                            return res.status(400).json({
                                message: "Task is already assigned to another user",
                                data: {}
                            });
                        }
                        // Only add to pendingTasks if task is not completed
                        if (!task.completed) {
                            user.pendingTasks.push(taskId);
                            task.assignedUser = user._id.toString();
                            task.assignedUserName = user.name;
                            await task.save();
                        }
                    }
                }
            }

            await user.save();

            res.status(201).json({
                message: "User created",
                data: user
            });
        } catch (err) {
            res.status(500).json({
                message: "Error creating user",
                data: err.message
            });
        }
    });

    // Route for /users/:id
    var userRoute = router.route('/users/:id');

    // GET /users/:id - Get a specific user
    userRoute.get(async function (req, res) {
        try {
            // Validate ObjectId format
            if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
                return res.status(404).json({
                    message: "User not found",
                    data: {}
                });
            }

            var select = req.query.select ? JSON.parse(req.query.select) : {};
            
            var query = User.findById(req.params.id);
            
            if (Object.keys(select).length > 0) {
                query = query.select(select);
            }
            
            var user = await query.exec();

            if (!user) {
                return res.status(404).json({
                    message: "User not found",
                    data: {}
                });
            }

            res.status(200).json({
                message: "OK",
                data: user
            });
        } catch (err) {
            res.status(404).json({
                message: "User not found",
                data: {}
            });
        }
    });

    // PUT /users/:id - Replace an entire user
    userRoute.put(async function (req, res) {
        try {
            // Validate ObjectId format
            if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
                return res.status(404).json({
                    message: "User not found",
                    data: {}
                });
            }

            // Validate required fields
            if (!req.body.name || !req.body.email) {
                return res.status(400).json({
                    message: "Name and email are required",
                    data: {}
                });
            }

            var user = await User.findById(req.params.id);

            if (!user) {
                return res.status(404).json({
                    message: "User not found",
                    data: {}
                });
            }

            // Check if email is being changed and if new email already exists
            if (req.body.email !== user.email) {
                var existingUser = await User.findOne({ email: req.body.email });
                if (existingUser) {
                    return res.status(400).json({
                        message: "User with this email already exists",
                        data: {}
                    });
                }
            }

            // Store old pending tasks to clean up
            var oldPendingTasks = user.pendingTasks.slice();

            // Update user fields
            user.name = req.body.name;
            user.email = req.body.email;
            
            var newPendingTasks = req.body.pendingTasks || [];
            
            // Validate new pending tasks and check for conflicts
            var validatedPendingTasks = [];
            for (var k = 0; k < newPendingTasks.length; k++) {
                var checkTaskId = newPendingTasks[k];
                var checkTask = await Task.findById(checkTaskId);
                if (checkTask) {
                    // Check if task is already assigned to another user
                    if (checkTask.assignedUser && checkTask.assignedUser !== "" && checkTask.assignedUser !== req.params.id) {
                        return res.status(400).json({
                            message: "Task is already assigned to another user",
                            data: {}
                        });
                    }
                    // Only add to pendingTasks if task is not completed
                    if (!checkTask.completed) {
                        validatedPendingTasks.push(checkTaskId);
                    }
                }
            }
            
            user.pendingTasks = validatedPendingTasks;

            // Two-way reference maintenance
            // Remove user from old pending tasks that are not in the new list
            for (var i = 0; i < oldPendingTasks.length; i++) {
                var oldTaskId = oldPendingTasks[i];
                if (!user.pendingTasks.includes(oldTaskId)) {
                    var oldTask = await Task.findById(oldTaskId);
                    if (oldTask && oldTask.assignedUser === req.params.id) {
                        oldTask.assignedUser = "";
                        oldTask.assignedUserName = "unassigned";
                        await oldTask.save();
                    }
                }
            }

            // Add user to new pending tasks
            for (var j = 0; j < user.pendingTasks.length; j++) {
                var newTaskId = user.pendingTasks[j];
                var newTask = await Task.findById(newTaskId);
                if (newTask) {
                    newTask.assignedUser = user._id.toString();
                    newTask.assignedUserName = user.name;
                    await newTask.save();
                }
            }

            await user.save();

            res.status(200).json({
                message: "User updated",
                data: user
            });
        } catch (err) {
            res.status(500).json({
                message: "Error updating user",
                data: err.message
            });
        }
    });

    // DELETE /users/:id - Delete a user
    userRoute.delete(async function (req, res) {
        try {
            // Validate ObjectId format
            if (!req.params.id.match(/^[0-9a-fA-F]{24}$/)) {
                return res.status(404).json({
                    message: "User not found",
                    data: {}
                });
            }

            var user = await User.findById(req.params.id);

            if (!user) {
                return res.status(404).json({
                    message: "User not found",
                    data: {}
                });
            }

            // Two-way reference: Unassign all tasks assigned to this user
            for (var i = 0; i < user.pendingTasks.length; i++) {
                var taskId = user.pendingTasks[i];
                var task = await Task.findById(taskId);
                if (task && task.assignedUser === req.params.id) {
                    task.assignedUser = "";
                    task.assignedUserName = "unassigned";
                    await task.save();
                }
            }

            await User.findByIdAndDelete(req.params.id);

            res.status(200).json({
                message: "User deleted",
                data: user
            });
        } catch (err) {
            res.status(500).json({
                message: "Error deleting user",
                data: err.message
            });
        }
    });

    return router;
};

