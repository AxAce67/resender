// An orthographic sphere can be drawn directly from screen coordinates. One triangle
// covers the canvas, with the sphere center at its bottom and room for the atmosphere.
const vertex = `#version 300 es
out vec2 point;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  point = vec2(p.x, (p.y + 1.0) * 0.5) * 1.04;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 point;
out vec4 color;
uniform sampler2D day;
uniform sampler2D lights;
uniform float tilt;
uniform float turn;
const float pi = 3.14159265;
void main() {
  float radius = length(point);
  float edge = fwidth(radius);
  if (radius > 1.04) discard;
  vec3 sun = normalize(vec3(0.86, 0.42, -0.3));
  vec3 normal = vec3(point, sqrt(max(0.0, 1.0 - radius * radius)));
  // Undo the axial tilt, then rotate the texture in longitude.
  float y = normal.y * cos(tilt) + normal.z * sin(tilt);
  float z = normal.z * cos(tilt) - normal.y * sin(tilt);
  vec2 uv = vec2(0.5 - (turn + atan(z, normal.x)) / (2.0 * pi),
                 0.5 - asin(clamp(y, -1.0, 1.0)) / pi);
  float height = dot(normal, sun);
  float daylight = smoothstep(-0.12, 0.55, height);
  float value = texture(day, uv).r * (0.13 + daylight * 0.62);
  value += pow(texture(lights, uv).r, 1.1) * 1.5 * (1.0 - daylight);
  value += pow(1.0 - normal.z, 3.0) * (0.04 + 0.5 * smoothstep(-0.35, 0.7, height));
  float depth = clamp(sqrt(max(0.0, 1.0 - radius * radius / (1.04 * 1.04))) / 0.27, 0.0, 1.0);
  float lit = smoothstep(-0.35, 0.8, dot(normalize(point), sun.xy));
  float air = pow(depth, 4.0) * (0.03 + lit * 0.45);
  color = mix(vec4(vec3(min(value, 1.0)), 1.0), vec4(air), smoothstep(1.0-edge, 1.0+edge, radius));
}`;

export async function drawEarth(canvas: HTMLCanvasElement, home: [number, number]) {
  const gl = canvas.getContext("webgl2", {
    antialias: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true
  });
  if (!gl) throw new Error("WebGL2 unavailable");
  const images = await Promise.all(["day", "lights"].map(async (name) => {
    const image = new Image();
    image.src = `/earth/${name}.webp`;
    await image.decode();
    return image;
  }));
  const program = gl.createProgram();
  if (!program) throw new Error("Cannot create globe program");
  const textures: WebGLTexture[] = [];
  const dispose = () => {
    for (const texture of textures) gl.deleteTexture(texture);
    gl.deleteProgram(program);
  };
  try {
    for (const [index, source] of [vertex, fragment].entries()) {
      const shader = gl.createShader(index ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      if (!shader) throw new Error("Cannot create globe shader");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("Cannot link globe program");
    gl.useProgram(program);
    for (const [index, image] of images.entries()) {
      const texture = gl.createTexture();
      if (!texture) throw new Error("Cannot create globe texture");
      textures.push(texture);
      gl.activeTexture(gl.TEXTURE0 + index);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(gl.getUniformLocation(program, index ? "lights" : "day"), index);
    }
    if (gl.getError() !== gl.NO_ERROR) throw new Error("Cannot load globe textures");
  } catch (error) {
    dispose();
    throw error;
  }

  const [latitude, longitude] = home.map((degrees) => degrees * Math.PI / 180);
  gl.uniform1f(gl.getUniformLocation(program, "tilt"), latitude - 0.8);
  const turn = gl.getUniformLocation(program, "turn");
  let frame = 0;
  const render = (now: number) => {
    gl.uniform1f(turn, -longitude - Math.PI / 2 + Math.sin(now / 60_000 * 2 * Math.PI) * 0.16);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const loop = (now: number) => {
    render(now);
    frame = requestAnimationFrame(loop);
  };
  const resize = () => {
    const ratio = Math.min(1.5, devicePixelRatio);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    render(performance.now());
  };
  const resizing = new ResizeObserver(resize);
  resizing.observe(canvas);
  const watching = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry.isIntersecting) frame = requestAnimationFrame(loop);
  });
  watching.observe(canvas);
  resize();

  return () => {
    cancelAnimationFrame(frame);
    resizing.disconnect();
    watching.disconnect();
    dispose();
  };
}
