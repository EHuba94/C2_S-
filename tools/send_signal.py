"""Send a workload signal to the running simulation.

From a terminal:   python tools/send_signal.py HIGH_LOAD
From your model:   from send_signal import send_signal
                   send_signal("HIGH_LOAD", source="my-model")

Needs only Python 3.8 or newer, without extra packages.
"""

import argparse
import json
import urllib.error
import urllib.request

ADDRESS = "http://127.0.0.1:4400/api/signals"

# Local addresses must not go through a proxy that the computer may be set up to use.
_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def send_signal(signal, source=None, address=ADDRESS, timeout=2):
    """Send one signal and return the simulation's answer as a dictionary.

    "started" and "ended" list the interventions that the signal changed. "run" is the state of
    the run: signals have an effect only while it is "running".
    Raises OSError if the simulation cannot be reached or refuses the signal.
    """
    message = {"signal": signal}
    if source is not None:
        message["source"] = source
    request = urllib.request.Request(
        address,
        data=json.dumps(message).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    with _opener.open(request, timeout=timeout) as response:
        return json.load(response)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Send a workload signal to the simulation.")
    parser.add_argument("signal", help="for example HIGH_LOAD or NORMAL_LOAD")
    parser.add_argument("--source", default="send_signal.py", help="who sends it, for the log")
    parser.add_argument("--address", default=ADDRESS)
    options = parser.parse_args()
    try:
        answer = send_signal(options.signal, options.source, options.address)
    except urllib.error.HTTPError as error:
        raise SystemExit(f"Refused: {error.read().decode('utf-8', 'replace')}")
    except OSError as error:
        raise SystemExit(f"The simulation cannot be reached at {options.address}: {error}")
    print(json.dumps(answer, indent=2))
