FROM node:22-slim AS ui
WORKDIR /ui
COPY athena-frontend/package*.json ./
RUN npm install --package-lock-only --ignore-scripts && npm ci
COPY athena-frontend/ ./
RUN npm run build
FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && mkdir /data && chown 10001 /data
COPY app/ app/
COPY --from=ui /ui/dist athena-frontend/dist
ENV ATHENA_DATA=/data PYTHONDONTWRITEBYTECODE=1
USER 10001
CMD ["uvicorn","app.web:app","--host","0.0.0.0","--port","8000"]
