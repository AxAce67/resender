import {
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  TextureLoader,
  Vector3,
  WebGLRenderer
} from "three";

/** The box shows the upper half of the globe, with this much room around it for the air */
const MARGIN = 1.04;
const SWAY = 0.16;
const SWAY_MS = 60_000;

const vertexShader = `
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const groundShader = `
  uniform sampler2D day;
  uniform sampler2D lights;
  uniform vec3 sun;
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vec3 normal = normalize(vNormal);
    float facing = max(normal.z, 0.0);
    float height = dot(normal, sun);
    float daylight = smoothstep(-0.12, 0.55, height);
    float ground = texture2D(day, vUv).r;
    float city = texture2D(lights, vUv).r;
    float color = ground * (0.13 + daylight * 0.62);
    color += pow(city, 1.1) * 1.5 * (1.0 - daylight);
    float rim = pow(1.0 - facing, 3.5);
    color += rim * (0.04 + 0.5 * smoothstep(-0.35, 0.7, height));
    gl_FragColor = vec4(vec3(min(color, 1.0)), 1.0);
  }
`;

const airShader = `
  uniform vec3 sun;
  varying vec3 vNormal;
  void main() {
    vec3 normal = normalize(vNormal);
    float depth = clamp(-normal.z / 0.27, 0.0, 1.0);
    float lit = smoothstep(-0.35, 0.8, dot(normalize(vec3(normal.xy, 0.0)), sun));
    gl_FragColor = vec4(vec3(1.0), pow(depth, 4.0) * (0.03 + lit * 0.45));
  }
`;

export async function drawEarth(canvas: HTMLCanvasElement, home: [number, number]) {
  const loader = new TextureLoader();
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
    // Fails without a graphics chip, where moving would be slow
    failIfMajorPerformanceCaveat: true
  });
  const [day, lights] = await Promise.all(
    ["/earth/day.webp", "/earth/lights.webp"].map((url) => loader.loadAsync(url))
  );
  for (const texture of [day, lights]) {
    texture.wrapS = RepeatWrapping;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  }

  const sun = { value: new Vector3(0.86, 0.42, -0.3).normalize() };
  const scene = new Scene();
  const camera = new OrthographicCamera(-MARGIN, MARGIN, MARGIN, 0, -2, 2);
  const shape = new SphereGeometry(1, 160, 120);
  const ground = new Mesh(
    shape,
    new ShaderMaterial({
      vertexShader,
      fragmentShader: groundShader,
      uniforms: { day: { value: day }, lights: { value: lights }, sun }
    })
  );
  const air = new Mesh(
    shape,
    new ShaderMaterial({ vertexShader, fragmentShader: airShader, uniforms: { sun }, transparent: true, side: 1 })
  );
  air.scale.setScalar(MARGIN);
  scene.add(air, ground);

  const [latitude, longitude] = home.map((degrees) => (degrees * Math.PI) / 180);
  // Home sits near the upper edge, where the page leaves the globe uncovered
  ground.rotation.order = "XYZ";
  ground.rotation.x = latitude - 0.98;
  const facing = -longitude - Math.PI / 2;

  let frame = 0;
  function render(now: number) {
    ground.rotation.y = facing + Math.sin((now / SWAY_MS) * 2 * Math.PI) * SWAY;
    renderer.render(scene, camera);
  }
  function loop(now: number) {
    render(now);
    frame = requestAnimationFrame(loop);
  }
  function resize() {
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    render(performance.now());
  }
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
    for (const item of [day, lights, shape, ground.material, air.material, renderer]) item.dispose();
  };
}
