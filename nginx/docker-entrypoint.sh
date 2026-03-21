#!/bin/sh
# Nginx 配置生成脚本
# 将 nginx.conf.template 中的 ${PORT} 替换为实际端口

PORT=${PORT:-3000}
sed "s/\${PORT}/$PORT/g" /etc/nginx/conf.d/nginx.conf.template > /etc/nginx/conf.d/default.conf
echo "Nginx configured for port $PORT"

exec nginx -g 'daemon off;'
