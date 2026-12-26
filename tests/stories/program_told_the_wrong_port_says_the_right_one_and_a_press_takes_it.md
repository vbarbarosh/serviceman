# Program told the wrong port says the right one and a press takes it

Ed adds his recipes app, a program on his laptop, from **New service** and types the port he
remembers, 8082. The app takes 8099. He opens its page to see why it does not come up.

## Expected

Within a few seconds, long before the start gives up, its page says "It listens on 8099, not on
8082", with **Use port 8099** beside it. He presses it: the port is in the service's settings,
the rest of them as they were, the app is started again, and `recipes.localhost` answers.

## Why

The two numbers stand in two places, the app's own code and the service's settings, and a wrong
one looks like a slow start: a minute of waiting, then a question whether 8082 is the port. The
machine knows the answer from the first second, the way `ss -tulpn` typed there would say it.
