"""Compile the real OCEAN_FS shader from www/js/ocean.js with Mesa (EGL, surfaceless, GLES2)
and render preview frames to PNG. Usage: python3 tools/render_ocean.py out.png [day|dusk|night|storm]"""
import ctypes as C, re, sys, os
import numpy as np
from PIL import Image

os.environ.setdefault('EGL_PLATFORM', 'surfaceless')
egl = C.CDLL('libEGL.so.1'); gl = C.CDLL('libGLESv2.so.2')
EGL_DEFAULT = C.c_void_p(0)
VP = C.c_void_p
egl.eglGetDisplay.restype = VP; egl.eglGetDisplay.argtypes = [VP]
egl.eglInitialize.argtypes = [VP, VP, VP]
egl.eglChooseConfig.argtypes = [VP, VP, VP, C.c_int, VP]
egl.eglCreatePbufferSurface.argtypes = [VP, VP, VP]
egl.eglCreateContext.argtypes = [VP, VP, VP, VP]
egl.eglMakeCurrent.argtypes = [VP, VP, VP, VP]
gpd = egl.eglGetProcAddress; gpd.restype = C.c_void_p; gpd.argtypes = [C.c_char_p]
ptr = gpd(b'eglGetPlatformDisplayEXT')
EGL_PLATFORM_SURFACELESS_MESA = 0x31DD
if ptr:
    f = C.CFUNCTYPE(C.c_void_p, C.c_uint, C.c_void_p, C.c_void_p)(ptr)
    dpy = f(EGL_PLATFORM_SURFACELESS_MESA, None, None)
else:
    dpy = egl.eglGetDisplay(EGL_DEFAULT)
dpy = C.c_void_p(dpy)
maj, mnr = C.c_int(), C.c_int()
assert egl.eglInitialize(dpy, C.byref(maj), C.byref(mnr)), 'eglInitialize failed'
attribs = (C.c_int * 9)(0x3040, 0x0004, 0x3033, 0x0001, 0x3024, 8, 0x3022, 8, 0x3038)  # RENDERABLE=ES2, SURFACE=PBUFFER
cfg = C.c_void_p(); n = C.c_int()
egl.eglChooseConfig(dpy, attribs, C.byref(cfg), 1, C.byref(n)); assert n.value > 0, 'no config'
W, H = 1280, 720
pb = (C.c_int * 5)(0x3057, W, 0x3056, H, 0x3038)
egl.eglCreatePbufferSurface.restype = C.c_void_p
surf = C.c_void_p(egl.eglCreatePbufferSurface(dpy, cfg, pb))
egl.eglBindAPI(0x30A0)
egl.eglCreateContext.restype = C.c_void_p
ctxa = (C.c_int * 3)(0x3098, 2, 0x3038)
ctx = C.c_void_p(egl.eglCreateContext(dpy, cfg, None, ctxa)); assert ctx.value, 'no context'
assert egl.eglMakeCurrent(dpy, surf, surf, ctx)

src = open(os.path.join(os.path.dirname(__file__), '..', 'www', 'js', 'ocean.js')).read()
fs = re.search(r'OCEAN_FS = `(.*?)`;', src, re.S).group(1)
vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}'
gl.glCreateShader.restype = C.c_uint; gl.glCreateProgram.restype = C.c_uint; gl.glGetUniformLocation.restype = C.c_int
def shader(t, s):
    sh = gl.glCreateShader(t); b = C.c_char_p(s.encode()); gl.glShaderSource(sh, 1, C.byref(b), None); gl.glCompileShader(sh)
    ok = C.c_int(); gl.glGetShaderiv(sh, 0x8B81, C.byref(ok))
    if not ok.value:
        log = C.create_string_buffer(4096); gl.glGetShaderInfoLog(sh, 4096, None, log); raise SystemExit('COMPILE ERROR:\n' + log.value.decode())
    return sh
pr = gl.glCreateProgram(); gl.glAttachShader(pr, shader(0x8B31, vs)); gl.glAttachShader(pr, shader(0x8B30, fs)); gl.glLinkProgram(pr)
ok = C.c_int(); gl.glGetProgramiv(pr, 0x8B82, C.byref(ok)); assert ok.value, 'link failed'
gl.glUseProgram(pr)
print('shader compiled & linked OK (GLES2 / Mesa)')
buf = C.c_uint(); gl.glGenBuffers(1, C.byref(buf)); gl.glBindBuffer(0x8892, buf)
verts = (C.c_float * 6)(-1, -1, 3, -1, -1, 3); gl.glBufferData(0x8892, C.sizeof(verts), verts, 0x88E4)
loc = gl.glGetAttribLocation(pr, b'p'); gl.glEnableVertexAttribArray(loc); gl.glVertexAttribPointer(loc, 2, 0x1406, 0, 0, None)
gl.glViewport(0, 0, W, H)
U = lambda n: gl.glGetUniformLocation(pr, n.encode())
f1 = lambda n, v: gl.glUniform1f(U(n), C.c_float(v))
mode = sys.argv[2] if len(sys.argv) > 2 else 'day'
env = {'day': (0, 0, 0), 'dusk': (0.15, 0.85, 0), 'night': (0.85, 0, 0), 'storm': (0.3, 0, 0.9)}[mode]
scale = min(W / 1600, H / 900); ox = (W - 1600 * scale) / 2; oy = (H - 900 * scale) / 2
gl.glUniform2f(U('uRes'), C.c_float(W), C.c_float(H)); f1('uTime', 23.7); gl.glUniform2f(U('uOff'), C.c_float(ox), C.c_float(oy)); f1('uScale', scale)
isl = [800, 480, 80, 1, 520, 360, 46, 1, 1290, 250, 54, 1] + [0] * 20
lit = [1000, 420, 150, 1.5, 1180, 640, 110, 0.9, 600, 650, 140, -1.2] + [0] * 20
rip = [1000, 420, 0.5, 1.2, 1180, 640, 0.25, 0.8] + [0] * 24
gl.glUniform4fv(U('uIsl[0]'), 8, (C.c_float * 32)(*isl)); gl.glUniform4fv(U('uLit[0]'), 8, (C.c_float * 32)(*lit)); gl.glUniform4fv(U('uRip[0]'), 8, (C.c_float * 32)(*rip))
f1('uNight', env[0]); f1('uDusk', env[1]); f1('uStorm', env[2])
gl.glDrawArrays(4, 0, 3); gl.glFinish()
px = (C.c_ubyte * (W * H * 4))(); gl.glReadPixels(0, 0, W, H, 0x1908, 0x1401, px)
img = np.frombuffer(px, np.uint8).reshape(H, W, 4)[::-1]
Image.fromarray(img[:, :, :3]).save(sys.argv[1]); print('saved', sys.argv[1], 'mean', img[:, :, :3].mean(axis=(0, 1)).round(1))
