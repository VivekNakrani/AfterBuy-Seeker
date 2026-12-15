FROM node:24-alpine
WORKDIR /app
COPY backend/*.mjs ./backend/
ENV HOST=0.0.0.0 PORT=8787 AFTERBUY_MAX_RANGE_DAYS=31 AFTERBUY_DAILY_CALL_LIMIT=2500
EXPOSE 8787
CMD ["node", "backend/server.mjs"]
