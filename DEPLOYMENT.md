# 🚀 Deployment Guide - Render.com

This guide covers deploying the Nordiko KMS application to Render.com. The project needs to be split into **2 separate GitHub repositories** (backend and frontend) and deployed separately.

## 📋 Overview

The project has 3 parts:
1. **Backend** (server) - Node.js/Express API → Render Web Service
2. **Frontend** (client) - React/Vite app → Render Static Site
3. **Database** - MongoDB Atlas (cloud-hosted)

**Total deployment time**: ~1.5 hours

---

## 📝 Phase 1: Prepare GitHub Repositories (30 minutes)

### Step 1.1: Create Backend Repository

1. Go to https://github.com/new
2. Repository name: `nordiko-kms-backend`
3. Make it **Public** (free tier on Render requires public repos)
4. Click **"Create repository"**
5. **Don't initialize with README**

### Step 1.2: Create Frontend Repository

1. Go to https://github.com/new
2. Repository name: `nordiko-kms-frontend`
3. Make it **Public**
4. Click **"Create repository"**
5. **Don't initialize with README**

### Step 1.3: Prepare Backend Code

Create a new folder `nordiko-kms-backend` (outside the current project) and copy:
- ✅ `server/` folder
- ✅ `db/` folder
- ✅ `ai/` folder
- ✅ Root `package.json`
- ✅ `.env.example`
- ✅ `.gitignore`
- ✅ `render-backend.yaml` → rename to `render.yaml`

Then push to GitHub:
```bash
cd nordiko-kms-backend
git init
git add .
git commit -m "Initial backend commit"
git branch -M main
git remote add origin https://github.com/GITHUB_USERNAME/nordiko-kms-backend.git
git push -u origin main
```

### Step 1.4: Prepare Frontend Code

Create a new folder `nordiko-kms-frontend` and copy **everything inside** the `client/` folder to the root:
- ✅ All files from `client/` → root of `nordiko-kms-frontend`
- ✅ `render-frontend.yaml` → rename to `render.yaml`

Create `.gitignore`:
```
node_modules/
dist/
.env
.env.local
*.log
.DS_Store
```

Then push to GitHub:
```bash
cd nordiko-kms-frontend
git init
git add .
git commit -m "Initial frontend commit"
git branch -M main
git remote add origin https://github.com/GITHUB_USERNAME/nordiko-kms-frontend.git
git push -u origin main
```

> 💡 **Detailed instructions**: See [SEPARATE_REPOS.md](./SEPARATE_REPOS.md) for more details on separating the code.

---

## 🗄️ Phase 2: Set Up MongoDB Atlas Database (15 minutes)

> **Note**: MongoDB Atlas is used instead of Render's PostgreSQL. Atlas provides Vector Search capabilities needed for the AI chatbot.

### Step 2.1: Create MongoDB Atlas Account

1. Go to https://www.mongodb.com/cloud/atlas/register
2. Sign up for a free account
3. Verify the email address

### Step 2.2: Create Free Cluster

1. Click **"Build a Database"**
2. Choose **"M0 FREE"** tier
3. Select **Cloud Provider** and **Region** (choose closest to Render region)
4. Click **"Create"**
5. Wait 3-5 minutes for cluster creation

### Step 2.3: Create Database User

1. In "Database Access" section, click **"Add New Database User"**
2. Choose **"Password"** authentication
3. Username: `nordiko_kms_user` (or any username)
4. Password: Generate secure password (save it!)
5. Database User Privileges: **"Atlas admin"** (for free tier)
6. Click **"Add User"**

### Step 2.4: Configure Network Access

1. In "Network Access" section, click **"Add IP Address"**
2. Click **"Allow Access from Anywhere"** (for development)
   - Or add Render's IP ranges for production
3. Click **"Confirm"**

### Step 2.5: Get Connection String

1. Click **"Connect"** on the cluster
2. Choose **"Connect your application"**
3. Driver: **Node.js**, Version: **5.5 or later**
4. Copy the connection string (looks like: `mongodb+srv://username:password@cluster.mongodb.net/`)
5. Replace `<password>` with the database user password from Step 2.3
6. Add database name: `mongodb+srv://username:password@cluster.mongodb.net/nordiko_kms?retryWrites=true&w=majority`
7. **Save this connection string** - needed for Step 3.3

### Step 2.6: Create Atlas Vector Search Index

1. In Atlas dashboard, go to **"Search"** tab
2. Click **"Create Search Index"**
3. Select **"JSON Editor"**
4. Paste this configuration:
```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 1536,
      "similarity": "cosine"
    }
  ]
}
```
5. **Index Name**: `vector_index`
6. **Database**: `nordiko_kms`
7. **Collection**: `wikiEmbeddings`
8. Click **"Create"**
9. Wait 2-3 minutes for index creation

**Note**: The app will work without this index but will use a slower fallback method for vector search.

---

## 🔧 Phase 3: Deploy Backend (20 minutes)

### Step 3.1: Create Web Service

1. Render Dashboard → **"New +"** → **"Web Service"**
2. **Connect GitHub** (if not already)
3. **Select repository**: `nordiko-kms-backend`
4. Click **"Connect"**

### Step 3.2: Configure Backend

Fill in:
- **Name**: `nordiko-kms-api`
- **Environment**: `Node`
- **Region**: Same as database
- **Branch**: `main`
- **Root Directory**: (leave empty)
- **Build Command**: `npm install`
- **Start Command**: `node server/index.js`
- **Plan**: Free

### Step 3.3: Set Environment Variables

Add these environment variables (click **"Secret"** for passwords/API keys):

| Key | Value |
|-----|-------|
| `NODE_ENV` | `production` |
| `PORT` | `10000` |
| `MONGODB_URI` | (from Step 2.5 - Connection string) ⚠️ Secret |
| `DB_NAME` | `nordiko_kms` |
| `JWT_SECRET` | (random string) ⚠️ Secret |
| `OPENAI_API_KEY` | (OpenAI API key) ⚠️ Secret |
| `FRONTEND_URL` | `https://nordiko-kms-frontend.onrender.com` (update after frontend deploys) |

### Step 3.4: Deploy

1. Click **"Create Web Service"**
2. Wait 5-10 minutes
3. **Copy the URL**: `https://nordiko-kms-api.onrender.com`

---

## 🎨 Phase 4: Deploy Frontend (15 minutes)

### Step 4.1: Create Static Site

1. Render Dashboard → **"New +"** → **"Static Site"**
2. **Select repository**: `nordiko-kms-frontend`
3. Click **"Connect"**

### Step 4.2: Configure Frontend

Fill in:
- **Name**: `nordiko-kms-frontend`
- **Branch**: `main`
- **Root Directory**: (leave empty)
- **Build Command**: `npm install && npm run build`
- **Publish Directory**: `dist`
- **Plan**: Free

### Step 4.3: Set Environment Variables

Add one environment variable:
- **Key**: `VITE_API_URL`
- **Value**: `https://nordiko-kms-api.onrender.com` (the backend URL)

### Step 4.4: Deploy

1. Click **"Create Static Site"**
2. Wait 5-10 minutes
3. **Copy the URL**: `https://nordiko-kms-frontend.onrender.com`

### Step 4.5: Update Backend CORS

1. Go back to backend service (`nordiko-kms-api`)
2. **Environment** tab
3. Find `FRONTEND_URL` variable
4. Click **"Edit"**
5. Change to: `https://nordiko-kms-frontend.onrender.com`
6. Click **"Save Changes"** (auto-redeploys)

---

## 🗃️ Phase 5: Database Setup (Automatic)

MongoDB is schema-less, so no migrations are needed! The application will automatically:
- Create collections when first used
- Create indexes on first connection (see `db/config.js`)

**Note**: Ensure the Atlas Vector Search index is created (Phase 2, Step 2.6) before using the chatbot.

**Optional**: Create a test user via the registration endpoint or MongoDB Compass.

---

## ✅ Phase 6: Test the Deployment (10 minutes)

1. **Visit frontend**: `https://nordiko-kms-frontend.onrender.com`
2. **Check backend health**: `https://nordiko-kms-api.onrender.com/health`
3. **Test registration/login**
4. **Create a test wiki article**
5. **Test the chatbot**

---

## 🐛 Troubleshooting

### Backend won't start
- Check **"Logs"** tab in Render dashboard
- Verify all environment variables are set correctly
- Check database connection string

### Frontend shows errors
- Check browser console (F12)
- Verify `VITE_API_URL` is set correctly
- Check backend CORS settings

### Database connection fails
- Verify `MONGODB_URI` in environment variables is correct
- Check MongoDB Atlas cluster is running (green status)
- Verify network access allows connections from Render
- Ensure username and password in connection string are correct

### Build fails
- Check build logs in Render
- Verify `package.json` has all dependencies
- Check Node.js version compatibility

---

## ⚠️ Important Notes

### Free Tier Limitations
- Services spin down after 15 minutes of inactivity
- First request after spin-down takes 30-60 seconds
- Database has limited storage (512 MB on free tier)
- Consider upgrading for production use

### Security
- Never commit `.env` files
- Use "Secret" checkbox in Render for passwords/API keys
- Change default JWT_SECRET in production
- Use strong passwords

### Environment Variables Summary

**Backend needs:**
- `MONGODB_URI` (MongoDB Atlas connection string)
- `DB_NAME` (database name, usually `nordiko_kms`)
- `JWT_SECRET` (random string)
- `OPENAI_API_KEY` (OpenAI API key)
- `FRONTEND_URL` (set after frontend deploys)

**Frontend needs:**
- `VITE_API_URL` (the backend URL)

---

## 🎉 Success!

Once everything is deployed, the application will be available at:
- **Frontend**: `https://nordiko-kms-frontend.onrender.com`
- **Backend**: `https://nordiko-kms-api.onrender.com`
- **Database**: MongoDB Atlas (cloud-hosted)

---

## 📞 Need Help?

1. **Check logs**: Render Dashboard → Service → "Logs" tab
2. **Check browser console**: Press F12 → "Console" tab
3. **Verify environment variables**: Ensure all are set correctly
4. **Check database status**: Should be green/running
