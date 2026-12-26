"""External oracle for the Blood fixture. Requires FFmpeg with libx264 and MP4 PCM."""
import json
import os
from pathlib import Path
import struct
import subprocess
import tempfile

LAB = Path(__file__).resolve().parent
FRAME = 64 * 32
ENCODE = ["-c:v", "libx264", "-crf", "16", "-threads:v", "1", "-bf", "3",
          "-g", "48", "-x264-params", "b-adapt=0:scenecut=0", "-c:a", "pcm_s16le"]


def ff(*args):
    return subprocess.check_output(["ffmpeg", "-nostdin", "-v", "error",
                                    "-threads", "1", *args])


def frame_id(y):
    # Average the eight luma stripes, ignoring compression noise and the bar.
    return sum((sum(y[x::64]) > 128 * 32) << bit
               for bit, x in enumerate(range(4, 64, 8)))


def verify(path, start, count, seeks):
    data = subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
        "frame=pict_type,pts_time,key_frame:stream=codec_name", "-of", "json", path])
    info = json.loads(data)
    assert info["streams"][0]["codec_name"] == "h264"
    frames = info["frames"]
    b_frames = sum(f["pict_type"] == "B" for f in frames)
    assert len(frames) == count and b_frames > 0
    if start == 0:
        assert not frames[13]["key_frame"] and not frames[229]["key_frame"]
    y = ff("-i", path, "-an", "-vf", "extractplanes=y", "-f", "rawvideo", "-")
    assert len(y) == count * FRAME
    for i, frame in enumerate(frames):
        assert abs(float(frame["pts_time"]) - i / 24) < 1e-6
        assert frame_id(y[i*FRAME:(i+1)*FRAME]) == start + i, i
    for i in seeks:
        plane = ff("-ss", f"{i/24:.6f}", "-i", path, "-an", "-frames:v", "1",
                   "-vf", "extractplanes=y", "-f", "rawvideo", "-")
        assert len(plane) == FRAME and frame_id(plane) == start + i, i
    # One signed, nonzero sample every 2,000 samples. Check all intervening zeros.
    pcm = ff("-i", path, "-vn", "-f", "s16le", "-")
    expected = bytearray(count * 2000 * 2)
    for i in range(count):
        struct.pack_into("<h", expected, i * 4000, (start + i + 1) * 128)
    assert pcm == expected, "PCM shifted or changed"
    print(path.name, count, "frames,", b_frames, "B-frames,", len(seeks),
          "input seeks,", len(pcm) // 2, "PCM samples passed")


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Run without -O to enable assertions")
    with tempfile.TemporaryDirectory(prefix="shot-oracle-") as directory:
        tmp = Path(directory)
        env = dict(os.environ, SHOT_ORACLE_DIR=directory, BLOOD_NO_VERDICT_CACHE="1")
        subprocess.run(["blood", "test", "--engine", "native"], check=True,
                       cwd=LAB / "clock", env=env)
        src, cut = tmp / "source.mp4", tmp / "cut.mp4"
        ff("-f", "rawvideo", "-pixel_format", "yuv420p", "-video_size", "64x32",
           "-framerate", "24", "-i", tmp / "frames.yuv", "-i", tmp / "marks.wav",
           *ENCODE, src)
        verify(src, 0, 240, [229, 13, 228, 12, 230, 14, 47, 49, 48, 239, 0])
        ff("-i", src, "-vf", "trim=start_frame=13:end_frame=229,setpts=PTS-STARTPTS",
           "-af", "atrim=start_sample=26000:end_sample=458000,asetpts=PTS-STARTPTS",
           *ENCODE, cut)
        verify(cut, 13, 216, [215, 1, 214, 0, 145, 143, 144, 95, 97, 96, 2])
