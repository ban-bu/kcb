# 使用轻量级 Python 基础镜像
FROM python:3.9-slim

# 设置工作目录
WORKDIR /app

# 复制当前目录下的所有文件到容器的 /app 目录
COPY . .

# Railway 会在运行时注入 PORT 环境变量
# 我们通过 server.py 读取该变量并监听对应端口
CMD ["python", "server.py"]
