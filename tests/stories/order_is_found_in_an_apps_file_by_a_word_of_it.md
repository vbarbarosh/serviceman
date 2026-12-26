# An order is found in an app's file by a word of it

Jana's shop, a small app on her laptop, keeps its orders in a SQLite file, `shop.db`. A customer
rings about a parcel that has not come: Ann, from Berlin, the line is bad and she has no number at
hand. Jana opens the file from **Files**, and in it `orders`, and types `berlin` into **Find**.

## Expected

The three orders with Berlin somewhere in them are there, one of them East Berlin, whichever
column it is in, and in capitals or not. `berlin ann` leaves the one that has both, Berlin in its
city and Ann in its e-mail. A word that is in none finds none, and no error.

The same box still takes a condition, `paid = 0 AND city = 'Berlin'`: it compares, so it is read
as SQL, the box says `WHERE` before it where it says `HAS` before words, and a name mistyped in it
is SQLite's to refuse, `no such column: citty`.

## Why

Nobody on the phone thinks in columns. While the box took SQL alone, `berlin` was answered
`no such column: berlin`, and finding Ann meant knowing that the city is in `city` and writing
`city LIKE '%berlin%'` with someone waiting.
