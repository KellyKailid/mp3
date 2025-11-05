# Quick Setup Guide

## Step 1: Create .env File

Create a file named `.env` in the root directory with the following content:

```
MONGODB_URI=mongodb+srv://username:password@your-cluster.mongodb.net/mp3?retryWrites=true&w=majority
TOKEN=test_token
PORT=3000
```

**Replace:**
- `username` - Your MongoDB database username
- `password` - Your MongoDB database password
- `your-cluster` - Your MongoDB Atlas cluster address

## Step 2: Install Dependencies

```bash
npm install
```

## Step 3: Start the Server

```bash
npm start
```

Or for development mode with auto-restart:

```bash
npm run dev
```

## Step 4: Test the API

Open Postman and try:

```
GET http://localhost:3000/api/
```

This should return a message with your token.

## Step 5: Populate Database

Once your API is running, populate it with test data:

```bash
python3 database_scripts/dbFill.py -u "localhost" -p 3000 -n 20 -t 100
```

## Common Issues

### MongoDB Connection Error
- Make sure your IP is whitelisted in MongoDB Atlas (0.0.0.0/0 for "access from anywhere")
- Verify your connection string format
- Ensure username and password are correct (database credentials, not Atlas account)

### Port Already in Use
- Change the PORT in your .env file to a different port (e.g., 4000)
- Or kill the process using port 3000

### Import/Require Errors
- Run `npm install` to ensure all dependencies are installed
- Delete `node_modules` and `package-lock.json`, then run `npm install` again

## API Endpoint Quick Reference

### Users
- `GET /api/users` - Get all users
- `POST /api/users` - Create user (requires: name, email)
- `GET /api/users/:id` - Get specific user
- `PUT /api/users/:id` - Update user (requires: name, email)
- `DELETE /api/users/:id` - Delete user

### Tasks
- `GET /api/tasks` - Get all tasks
- `POST /api/tasks` - Create task (requires: name, deadline)
- `GET /api/tasks/:id` - Get specific task
- `PUT /api/tasks/:id` - Update task (requires: name, deadline)
- `DELETE /api/tasks/:id` - Delete task

## Sample POST Requests

### Create User
```json
POST http://localhost:3000/api/users
Content-Type: application/json

{
  "name": "John Doe",
  "email": "john@example.com"
}
```

### Create Task
```json
POST http://localhost:3000/api/tasks
Content-Type: application/json

{
  "name": "Complete Assignment",
  "description": "Finish MP3 implementation",
  "deadline": "2025-11-04T23:59:00.000Z"
}
```

For more detailed information, see IMPLEMENTATION.md

