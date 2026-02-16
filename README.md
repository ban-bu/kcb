# 科创板IPO问询趋势分析 - 网页版

这是一个基于纯前端技术（HTML/JS/Tailwind/Chart.js）构建的交互式数据分析工具，展示科创板IPO问询的趋势。

## 📁 目录结构

*   `index.html`: 网页入口
*   `script.js`: 数据处理与交互逻辑
*   `data.csv`: 分析数据源
*   `server.py`: 简易 Python 服务器（适配 Railway 部署）
*   `Dockerfile`: Docker 构建配置（适配 Railway 部署）

## 🚀 部署到 Railway

本项目已经配置为可以直接部署到 Railway (https://railway.app/)。

1.  **准备 GitHub 仓库**：
    *   在 GitHub 上创建一个新仓库。
    *   将本文件夹 (`web_analysis_js`) 中的所有文件上传到该仓库的根目录。
    
2.  **在 Railway 上新建项目**：
    *   登录 Railway。
    *   点击 "New Project" -> "Deploy from GitHub repo"。
    *   选择你刚才创建的仓库。
    *   Railway 会自动检测到 `Dockerfile` 并开始构建。

3.  **访问应用**：
    *   构建完成后，Railway 会生成一个分配的域名（或者你可以绑定自定义域名）。
    *   点击该域名即可访问分析工具。

## 💻 本地运行

如果你想在本地运行：

1.  确保安装了 Python 3。
2.  在终端中进入本目录。
3.  运行命令：
    ```bash
    python server.py
    ```
4.  打开浏览器访问 `http://localhost:8000`。
