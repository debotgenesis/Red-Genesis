"""Run inside an Isaac Lab v2.3.0 checkout with its RSL-RL environment."""
import sys
from pathlib import Path
import os

root = Path(os.environ.get("ISAACLAB_ROOT", "/workspace/IsaacLab"))
script = root / "scripts/reinforcement_learning/rsl_rl/train.py"
src = script.read_text()
sys.path.insert(0, str(script.parent))
out = Path(os.environ.get("R3D_OUTPUT", "genesis-run")).resolve()
out.mkdir(parents=True, exist_ok=False)
os.environ["R3D_OUTPUT"] = str(out)
sys.argv = [str(script), "--task", "Isaac-Velocity-Flat-Anymal-C-v0", "--num_envs", "256",
            "--seed", "42", "--max_iterations", "60", "--device", "cuda:0",
            "--headless", "--video", "--enable_cameras"]
config = '''
    import json, hashlib, time, imageio.v2 as imageio
    from pathlib import Path
    gpu = torch.cuda.get_device_name(0)
    if "6000" not in gpu or "RTX" not in gpu:
        raise RuntimeError("Expected RTX 6000 class hardware, got " + gpu)
    env_cfg.scene.env_spacing = 3.0
    env_cfg.viewer.eye = (0.0, -0.1, 70.0)
    env_cfg.viewer.lookat = (0.0, 0.0, 0.0)
    env_cfg.viewer.resolution = (1440, 1440)
    env_cfg.viewer.origin_type = "world"
    from isaaclab.managers import TerminationTermCfg
    def left_cell(env):
        xy = env.scene["robot"].data.root_pos_w[:, :2] - env.scene.env_origins[:, :2]
        return torch.amax(torch.abs(xy), dim=1) > 1.1
    env_cfg.terminations.cell_boundary = TerminationTermCfg(func=left_cell)
'''
recorder = '''
    output = Path(os.environ["R3D_OUTPUT"])
    base = env.unwrapped
    assert base.num_envs == 256 and base.scene["robot"].num_instances == 256
    assert str(base.device).startswith("cuda")
    dt = float(base.step_dt)
    frames = []
    writer = imageio.get_writer(str(output / "training.mp4"), fps=1/dt, codec="libx264",
        pixelformat="yuv420p", quality=8, output_params=["-movflags", "+faststart"])
    class Capture(gym.Wrapper):
        def step(self, actions):
            result = self.env.step(actions)
            obs, reward, terminated, truncated, extras = result
            assert reward.numel() == 256 and actions.shape[0] == 256
            rgb = self.env.render()
            assert rgb.shape == (1440,1440,3)
            writer.append_data(rgb)
            frames.append([float(reward.mean().item()), int((terminated | truncated).sum().item())])
            return result
    env = Capture(env)
    started = time.monotonic()
'''
end = '''
    writer.close()
    checkpoint = output / "policy.pt"
    runner.save(str(checkpoint))
    def sha(path):
        return hashlib.sha256(path.read_bytes()).hexdigest()
    info = dict(schema=1, task=args_cli.task, gpu=gpu, count=base.num_envs, seed=env_cfg.seed,
        camera="fixed-overhead", iterations=agent_cfg.max_iterations, dt=dt, samples=frames,
        runtime=time.monotonic()-started, videoHash=sha(output/"training.mp4"),
        policyHash=sha(checkpoint), trainerHash=sha(Path(__file__)))
    assert len(frames)==agent_cfg.max_iterations*agent_cfg.num_steps_per_env
    (output/"run.json").write_text(json.dumps(info,allow_nan=False))
'''
start = src.index("    env = gym.make(")
src = src[:start] + config + src[start:]
start = src.index("    # wrap for video recording")
stop = src.index("    env = RslRlVecEnvWrapper", start)
src = src[:start] + recorder + src[stop:]
pos = src.index("\n", src.index("    runner.learn("))
src = src[:pos] + end + src[pos:]
exec(compile(src, str(script), "exec"), {"__file__": str(script), "__name__": "__main__"})
