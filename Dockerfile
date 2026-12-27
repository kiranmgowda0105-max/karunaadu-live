# 1. Build the page.
FROM node:24-alpine AS frontend
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# 2. Put the page inside the Spring Boot app and build one jar.
FROM eclipse-temurin:27-jdk AS backend
WORKDIR /app
COPY backend/.mvn .mvn
COPY backend/mvnw backend/pom.xml ./
RUN chmod +x mvnw && ./mvnw -B -q dependency:go-offline
COPY backend/src src
COPY --from=frontend /app/dist src/main/resources/static
RUN ./mvnw -B -q package -DskipTests

# 3. Run it with only Java installed, as a normal user.
FROM eclipse-temurin:27-jre
WORKDIR /app
COPY --from=backend /app/target/*.jar app.jar
RUN useradd --system app
USER app
CMD ["java", "-XX:MaxRAMPercentage=60", "-jar", "app.jar"]
