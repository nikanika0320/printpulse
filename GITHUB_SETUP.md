# How to Push PrintPulse to GitHub

Follow these steps exactly. Takes about 10 minutes.

---

## Step 1: Create the GitHub repository

1. Go to **https://github.com/new**
2. Repository name: `printpulse`
3. Description: `Open-source printer monitoring — toner levels, alerts, and PDF reports`
4. Set to **Public**
5. **DO NOT** check "Add a README" (we already have one)
6. Click **Create repository**

---

## Step 2: Push from your computer

Open PowerShell in the project folder and run these commands one by one:

```powershell
cd "C:\Users\n.sarkisov\Desktop\printwatch\printwatch"

# Initialize git (if not already done)
git init

# Add your GitHub repo as the remote
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/printpulse.git

# Stage all files
git add .

# First commit
git commit -m "feat: initial release v1.0.0 - PrintPulse printer monitoring"

# Push to GitHub
git branch -M main
git push -u origin main
```

Replace `YOUR_GITHUB_USERNAME` with your actual GitHub username.

---

## Step 3: Add GitHub Actions secrets (for Docker Hub auto-build)

1. Go to your repo → **Settings** → **Secrets and variables** → **Actions**
2. Click **New repository secret** and add:

| Secret name | Value |
|---|---|
| `DOCKER_USERNAME` | Your Docker Hub username |
| `DOCKER_TOKEN` | Docker Hub access token (create at hub.docker.com → Account Settings → Security) |

After this, every push to `main` will automatically build and push Docker images to Docker Hub.

---

## Step 4: Host the marketing website for FREE (GitHub Pages)

1. In your repo, go to **Settings** → **Pages**
2. Source: **Deploy from a branch**
3. Branch: `main` · Folder: `/website`
4. Click **Save**

Your website will be live at: `https://YOUR_GITHUB_USERNAME.github.io/printpulse`

To use a custom domain (e.g. `printpulse.io`):
- Buy the domain at Namecheap or Cloudflare (~$10/year)
- In GitHub Pages settings, add your custom domain
- Point your domain's DNS to GitHub Pages

---

## Step 5: Create a release (so users can download a specific version)

```powershell
git tag v1.0.0
git push origin v1.0.0
```

Then go to GitHub → **Releases** → **Create a release** → select `v1.0.0` → write release notes.

---

## Checklist

- [ ] Repo created on GitHub
- [ ] Code pushed to main branch
- [ ] GitHub Actions secrets added (DOCKER_USERNAME, DOCKER_TOKEN)
- [ ] Website live on GitHub Pages
- [ ] Custom domain purchased and pointed to GitHub Pages
- [ ] First release tagged (v1.0.0)
- [ ] Star your own repo so it looks less empty 😄
