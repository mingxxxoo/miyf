$ErrorActionPreference = "Stop"

# 构建镜像
docker compose -f docker-compose.yml -f docker-compose.build.yml build

# 推送镜像
docker push registry.cn-shanghai.aliyuncs.com/miyf/miyf_app:0.1.0
docker push registry.cn-shanghai.aliyuncs.com/miyf/miyf_nginx:0.1.0

Write-Host "构建并推送完成"