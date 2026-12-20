namespace {
constexpr unsigned surfaceCount = 112000;
constexpr unsigned spillEnd = surfaceCount + 108000;
constexpr unsigned floorEnd = spillEnd + 68000;
constexpr unsigned sculptureCount = 14000;
constexpr unsigned categoryCount = 5;
constexpr unsigned count = floorEnd + categoryCount * sculptureCount;
constexpr unsigned detailCount = sculptureCount * 3;
constexpr unsigned payloadCount = count + categoryCount * detailCount;
struct Seed { float angle, phase, variation, layer; };
struct Frame {
  float time, width, height, excitation;
  float selected, focusX, focusY, radius;
  float cameraY, cameraZ, aimY, focalLength;
};
Seed seeds[payloadCount];
Frame frame{};
unsigned randomState = 0x9ab45969u;
unsigned seededCount = 0;

float uniform() {
  randomState ^= randomState << 13;
  randomState ^= randomState >> 17;
  randomState ^= randomState << 5;
  return static_cast<float>(randomState & 0x00ffffffu) / 16777216.0f;
}

#include "sculptures.h"

float clamp(float value, float low, float high) {
  if (value != value || value < low) return low;
  return value > high ? high : value;
}


}

extern "C" {
__attribute__((import_module("gpu"), import_name("upload_frame")))
void uploadFrame(const Frame* data, unsigned size);
__attribute__((import_module("gpu"), import_name("draw_scene")))
void drawScene(unsigned pass, unsigned vertices, unsigned instances, unsigned firstInstance);

unsigned particle_count(unsigned showCategories) { return showCategories ? count : floorEnd; }

unsigned particle_data_count(unsigned showCategories) { return showCategories ? payloadCount : floorEnd; }

const Seed* particles(unsigned showCategories) {
  const unsigned requested = particle_data_count(showCategories);
  for (; seededCount < requested; ++seededCount) {
    if (seededCount >= floorEnd) {
      // Samples after count are destinations, never new draw instances.
      const unsigned category = seededCount < count
          ? (seededCount - floorEnd) / sculptureCount
          : (seededCount - count) / detailCount;
      float light = 0.0f;
      const Point point = sculpturePoint(category, light);
      seeds[seededCount] = {point.x, point.y, point.z, 4.0f + static_cast<float>(category) + light};
    } else {
      float kind = 3.0f;
      if (seededCount < surfaceCount) kind = 0.0f;
      else if (seededCount < spillEnd) kind = 2.0f;
      seeds[seededCount] = {uniform() * 6.2831853f, uniform(), uniform(), kind};
    }
  }
  return seeds;
}

const Point* music_positions() { return musicPositions; }
const unsigned* music_indices() { return musicIndices; }
unsigned music_vertex_count() { return sizeof(musicPositions) / sizeof(Point); }
unsigned music_triangle_count() { return musicTriangleCount; }

const Point* games_positions() { return gamesPositions; }
const unsigned* games_indices() { return gamesIndices; }
unsigned games_vertex_count() { return sizeof(gamesPositions) / sizeof(Point); }
unsigned games_triangle_count() { return gamesTriangleCount; }

const Point* apps_positions() { return appsPositions; }
const unsigned* apps_indices() { return appsIndices; }
unsigned apps_vertex_count() { return sizeof(appsPositions) / sizeof(Point); }
unsigned apps_triangle_count() { return appsTriangleCount; }

const Point* video_positions() { return videoPositions; }
const unsigned* video_indices() { return videoIndices; }
unsigned video_vertex_count() { return sizeof(videoPositions) / sizeof(Point); }
unsigned video_triangle_count() { return videoTriangleCount; }

const Frame* frame_uniforms() { return &frame; }

void update_frame(
    float seconds, float width, float height, float excitation, float selected,
    float focusX, float focusY) {
  // Quadratic crane path. The tangent at the ceiling leans forward,
  // then turns down toward the gallery while the lens stays on the same mark.
  const float t = clamp(seconds / 2.46f, 0.0f, 1.0f);
  const float u = t * t * (3.0f - 2.0f * t);
  const float v = 1.0f - u;
  const float cameraHeight = 13.2f * v * v + 2.0f * 10.15f * u * v + 1.69f * u * u;
  const float depth = 7.4f * u * (2.0f - u);
  frame = {
    clamp(seconds, 0.0f, 86400.0f), clamp(width, 1.0f, 8192.0f), clamp(height, 1.0f, 8192.0f),
    clamp(excitation, 0.0f, 1.0f), clamp(selected, 0.0f, static_cast<float>(categoryCount)),
    clamp(focusX, -1.0f, 1.0f), clamp(focusY, -1.0f, 1.0f), 2.45f,
    cameraHeight, depth, 0.75f, 3.40f + 0.30f * u
  };
}

void render_frame(
    float seconds, float width, float height, float excitation, float selected,
    float focusX, float focusY, unsigned showCategories) {
  update_frame(seconds, width, height, excitation, selected, focusX, focusY);
  if (!showCategories) frame.selected = -1.0f;
  uploadFrame(&frame, sizeof(Frame));
  drawScene(0, 3, 1, 0);
  // Fixed instances follow continuous paths from the opening onward.
  drawScene(1, 6, particle_count(showCategories), 0);
}
}
