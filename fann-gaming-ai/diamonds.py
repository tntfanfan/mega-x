"""Contract shared only by the test wallet and the private Guandan socket."""
import hashlib

DIAMONDS_PER_POINT = 100
MAX_POINTS = 1000


def player_id(account):
    return hashlib.sha256(("mega-x:guandan:" + account).encode()).hexdigest()
