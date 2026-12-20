#pragma once

#include "earth-map.h"

// Included with the renderer's deterministic random generator.
struct Point { float x, y, z; };
struct Stroke { Point from, to; float radius; };

float mix(float a, float b, float t) { return a + (b - a) * t; }

float sine(float turns) {
  turns -= static_cast<float>(static_cast<int>(turns));
  if (turns < 0.0f) turns += 1.0f;
  const float half = turns < 0.5f ? turns * 2.0f : (turns - 0.5f) * 2.0f;
  const float product = half * (1.0f - half);
  const float height = 16.0f * product / (5.0f - 4.0f * product);
  return turns < 0.5f ? height : -height;
}

Point stroke(Stroke line) {
  const float t = uniform();
  const float width = line.radius;
  return {
    mix(line.from.x, line.to.x, t) + (uniform() - 0.5f) * width,
    mix(line.from.y, line.to.y, t) + (uniform() - 0.5f) * width,
    mix(line.from.z, line.to.z, t) + (uniform() - 0.5f) * width
  };
}

Point ellipse(Point center, Point radius) {
  const float angle = uniform();
  const float height = uniform() * 2.0f - 1.0f;
  const float rim = __builtin_sqrtf(1.0f - height * height);
  return {
    center.x + radius.x * rim * sine(angle + 0.25f),
    center.y + radius.y * height,
    center.z + radius.z * rim * sine(angle)
  };
}

Point musicPoint() {
  const float t = uniform();
  const float strand = static_cast<float>(static_cast<unsigned>(uniform() * 10.0f)) / 9.0f;
  const float envelope = sine(t * 0.5f);
  const float note = 0.63f * sine(t * 3.1f + strand * 0.20f)
      + 0.39f * sine(t * 5.4f - strand * 0.12f)
      + 0.22f * sine(t * 8.1f);
  return {
    mix(-0.74f, 0.74f, t),
    0.30f + envelope * (note * (0.17f + strand * 0.25f) + (strand - 0.5f) * 0.13f),
    (strand - 0.5f) * 0.47f + (uniform() - 0.5f) * 0.048f
  };
}

Point between(Point a, Point b, float t) {
  return {mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t)};
}

Point earthPoint(float& light) {
  const float longitude = uniform();
  const float latitude = uniform();
  const unsigned u = static_cast<unsigned>(longitude * earthMapWidth);
  const unsigned v = static_cast<unsigned>(latitude * earthMapHeight);
  light = static_cast<float>(earthTone[v * earthMapWidth + u]) / 255.0f;

  constexpr float radius = 0.49f;
  constexpr float koreaMeridian = (180.0f + 128.0f) / 360.0f;
  constexpr float defaultYaw = 0.75f / 6.2831853f;
  const float axis = (latitude * 2.0f - 1.0f) * radius;
  const float rim = __builtin_sqrtf(radius * radius - axis * axis);
  const float turn = longitude - koreaMeridian + defaultYaw;
  const float x = rim * sine(turn);
  const float z = rim * sine(turn + 0.25f);
  return {x, radius + axis, z};
}

Point architecturePoint(float& light) {
  // A folded overhanging roof, a cantilevered terrace, and a recessed core.
  constexpr Point leftEave = {-0.68f, 0.69f, 0.49f};
  constexpr Point leftRear = {-0.62f, 0.71f, -0.50f};
  constexpr Point ridge = {0.12f, 0.98f, 0.53f};
  constexpr Point ridgeRear = {-0.02f, 0.86f, -0.53f};
  constexpr Point rightEave = {0.78f, 0.73f, 0.46f};
  constexpr Point rightRear = {0.71f, 0.68f, -0.43f};
  constexpr Point roofEdges[][2] = {
    {leftEave, ridge}, {ridge, rightEave}, {rightEave, rightRear},
    {leftEave, leftRear}, {leftRear, ridgeRear}, {ridgeRear, rightRear},
    {ridge, ridgeRear}
  };
  constexpr Point terrace[] = {
    {-0.89f, 0.37f, 0.53f}, {0.37f, 0.41f, 0.58f},
    {0.61f, 0.34f, -0.10f}, {-0.76f, 0.31f, -0.36f}
  };
  const unsigned panel = static_cast<unsigned>(uniform() * 25.0f);
  if (panel < 9) {
    const unsigned edge = panel < 7 ? panel : panel - 7;
    Point p = stroke({roofEdges[edge][0], roofEdges[edge][1], 0.023f});
    const float depth = uniform();
    p.y -= depth * depth * 0.067f;
    light = edge < 3 ? 0.77f : 0.52f;
    return p;
  }
  if (panel < 12) {
    const float fromRidge = uniform();
    const float frontToBack = uniform();
    const bool right = panel == 11;
    const Point fold = between(ridge, ridgeRear, frontToBack);
    const Point eave = right ? between(rightEave, rightRear, frontToBack)
        : between(leftEave, leftRear, frontToBack);
    Point p = between(fold, eave, fromRidge);
    p.y -= 0.022f * uniform();
    light = 0.32f;
    return p;
  }
  if (panel < 17) {
    const unsigned edge = (panel - 12) % 4;
    Point p = stroke({terrace[edge], terrace[(edge + 1) % 4], 0.026f});
    p.y -= 0.072f * uniform();
    light = edge < 2 ? 0.68f : 0.42f;
    return p;
  }

  const bool upper = panel < 22;
  const bool side = panel % 2 == 0;
  const float floor = upper ? 0.40f : 0.045f;
  const float x0 = upper ? -0.30f : -0.58f;
  const float x1 = upper ? 0.49f : 0.35f;
  const float front = upper ? 0.31f : 0.32f;
  const float bay = static_cast<float>(static_cast<unsigned>(uniform() * 8.0f)) / 7.0f;
  const float across = panel == 24 || panel == 21 ? uniform() : bay;
  const float x = side ? x1 : mix(x0, x1, across);
  const float z = side ? mix(-0.35f, front, across) : front;
  const float ceiling = upper ? 0.89f - 0.30f * (x > 0.12f ? x - 0.12f : 0.12f - x) : 0.33f;
  const float y = mix(floor, ceiling, uniform());
  light = side ? 0.35f : 0.25f;
  return {x + (uniform() - 0.5f) * 0.014f, y, z + (uniform() - 0.5f) * 0.014f};
}

Point catPoint(float x, float size) {
  const unsigned part = static_cast<unsigned>(uniform() * 12.0f);
  if (part < 5) return ellipse({x, 0.16f * size, 0.11f}, {0.088f * size, 0.15f * size, 0.08f * size});
  if (part < 8) return ellipse({x + 0.012f, 0.32f * size, 0.14f}, {0.066f * size, 0.069f * size, 0.062f * size});
  if (part < 10) {
    const float sign = part == 8 ? -1.0f : 1.0f;
    return stroke({{x + sign * 0.036f * size, 0.34f * size, 0.15f},
      {x + sign * 0.058f * size, 0.44f * size, 0.15f}, 0.035f * size});
  }
  const float t = uniform();
  return {x + 0.15f * sine(t * 0.31f) * size, (0.043f + 0.085f * t * t) * size,
    0.10f + t * 0.16f + (uniform() - 0.5f) * 0.035f};
}

Point shrinePoint() {
  const unsigned part = static_cast<unsigned>(uniform() * 14.0f);
  if (part < 4) {
    const float t = uniform() * 2.0f - 1.0f;
    const float y = part < 3 ? 0.74f + 0.10f * t * t : 0.57f + 0.022f * t * t;
    return {t * (part < 3 ? 0.68f : 0.56f), y + 0.044f * uniform(), (uniform() - 0.5f) * 0.24f};
  }
  if (part < 8) {
    const float side = part % 2 == 0 ? -1.0f : 1.0f;
    return stroke({{side * 0.47f, 0.02f, -0.035f}, {side * 0.41f, 0.78f, -0.035f}, 0.068f});
  }
  if (part < 10) {
    const float side = part % 2 == 0 ? -1.0f : 1.0f;
    const float x = side * 0.63f;
    return ellipse({x, 0.15f, 0.15f}, {0.041f, 0.12f, 0.047f});
  }
  if (part < 12) return catPoint(-0.16f, 1.05f);
  return catPoint(0.15f, 0.79f);
}

#include "music-model.h"
#include "games-model.h"
#include "apps-model.h"
#include "video-model.h"

constexpr unsigned musicTriangleCount = sizeof(musicCoverage) / sizeof(float);
constexpr unsigned gamesTriangleCount = sizeof(gamesCoverage) / sizeof(float);
constexpr unsigned appsTriangleCount = sizeof(appsCoverage) / sizeof(float);
constexpr unsigned videoTriangleCount = sizeof(videoCoverage) / sizeof(float);

struct SculptureMesh {
  const Point* positions;
  const Point* normals;
  const unsigned* indices;
  const float* coverage;
  unsigned triangleCount;
  unsigned bodyTriangles;
};

constexpr SculptureMesh musicMesh{
  musicPositions, musicNormals, musicIndices, musicCoverage, musicTriangleCount, musicBodyTriangles
};
constexpr SculptureMesh gamesMesh{
  gamesPositions, gamesNormals, gamesIndices, gamesCoverage, gamesTriangleCount, gamesBodyTriangles
};
constexpr SculptureMesh appsMesh{
  appsPositions, appsNormals, appsIndices, appsCoverage, appsTriangleCount, appsBodyTriangles
};
constexpr SculptureMesh videoMesh{
  videoPositions, videoNormals, videoIndices, videoCoverage, videoTriangleCount, videoBodyTriangles
};

Point interpolateTriangle(const Point* values, const unsigned* triangle, float u, float v) {
  const Point a = values[triangle[0]];
  const Point b = values[triangle[1]];
  const Point c = values[triangle[2]];
  return {a.x + u * (b.x - a.x) + v * (c.x - a.x),
          a.y + u * (b.y - a.y) + v * (c.y - a.y),
          a.z + u * (b.z - a.z) + v * (c.z - a.z)};
}

float packMeshMaterial(Point normal, float tone) {
  // Pack an octahedral normal and a six-bit tone into layer 8's 20 fractional bits.
  const float span = __builtin_fabsf(normal.x) + __builtin_fabsf(normal.y) + __builtin_fabsf(normal.z);
  float x = normal.x / span;
  float y = normal.y / span;
  if (normal.z < 0.0f) {
    const float foldedX = (1.0f - __builtin_fabsf(y)) * (x < 0.0f ? -1.0f : 1.0f);
    y = (1.0f - __builtin_fabsf(x)) * (y < 0.0f ? -1.0f : 1.0f);
    x = foldedX;
  }
  const unsigned u = static_cast<unsigned>(64.0f + x * 63.5f);
  const unsigned v = static_cast<unsigned>(64.0f + y * 63.5f);
  const unsigned finish = static_cast<unsigned>(tone * 63.0f + 0.5f);
  return static_cast<float>(u | (v << 7) | (finish << 14)) / 1048576.0f;
}

Point meshPoint(const SculptureMesh& mesh, float& light, float bodyBrightness = 0.12f) {
  const float area = uniform();
  unsigned first = 0;
  unsigned last = mesh.triangleCount - 1;
  while (first < last) {
    const unsigned middle = (first + last) / 2;
    if (area < mesh.coverage[middle]) last = middle;
    else first = middle + 1;
  }

  float u = uniform();
  float v = uniform();
  if (u + v > 1.0f) {
    u = 1.0f - u;
    v = 1.0f - v;
  }
  const unsigned* triangle = mesh.indices + first * 3;
  const Point normal = interpolateTriangle(mesh.normals, triangle, u, v);
  const Point point = interpolateTriangle(mesh.positions, triangle, u, v);
  const float grain = uniform();
  float tone = 0.78f + 0.20f * grain;
  if (first < mesh.bodyTriangles) {
    // In the model's local space the Z axis is perpendicular to its front face.
    const float length = __builtin_sqrtf(normal.x * normal.x + normal.y * normal.y + normal.z * normal.z);
    const float frontness = __builtin_fabsf(normal.z) / length;
    const float side = frontness < 0.70f ? 1.0f - frontness / 0.70f : 0.0f;
    const float sideWeight = side * side * (3.0f - 2.0f * side);
    const float bodyTone = bodyBrightness + 0.25f * grain * grain;
    tone = mix(bodyTone, tone, sideWeight);
  }
  light = packMeshMaterial(normal, tone);
  return {point.x + 0.004f * normal.x, point.y + 0.004f * normal.y, point.z + 0.004f * normal.z};
}

Point isolatedMeshPoint(const SculptureMesh& mesh, unsigned& meshState, float& light,
                        float bodyBrightness = 0.12f) {
  const unsigned sharedState = randomState;
  randomState = meshState;
  const Point point = meshPoint(mesh, light, bodyBrightness);
  meshState = randomState;
  randomState = sharedState;
  return point;
}

Point sculpturePoint(unsigned category, float& light) {
  switch (category) {
    case 0: {
      // Advance the shared stream exactly as the former Music sculpture did.
      static unsigned musicState = 0x7de34b61u;
      musicPoint();
      return isolatedMeshPoint(musicMesh, musicState, light, 0.25f);
    }
    case 1: {
      // Keep the shared random stream at its original position for the other sculptures.
      const unsigned state = randomState;
      architecturePoint(light);
      const unsigned next = randomState;
      randomState = state;
      const Point point = earthPoint(light);
      randomState = next;
      return point;
    }
    case 2: {
      // The other sculptures still receive the same seeds after the former Games icon.
      static unsigned gamesState = 0x53e17bb9u;
      shrinePoint();
      return isolatedMeshPoint(gamesMesh, gamesState, light);
    }
    case 3: return meshPoint(appsMesh, light);
    default: {
      // Appending Video must not change any of the original four seed streams.
      static unsigned videoState = 0xe3bcade9u;
      return isolatedMeshPoint(videoMesh, videoState, light);
    }
  }
}
