// Who Am I?: Bible people revealed one clue at a time, hardest clue first.
// Each entry: ["clue 1|clue 2|clue 3|clue 4", right name, wrong, wrong, wrong].
// Same shape as the trivia bank; the server shows one more clue every quarter of the round,
// and answering earlier scores more.
// (Leading underscore keeps Vercel from treating this file as its own API route.)
const CATS = {
  people: { name: "Bible people", qs: [
    ["I lived to be 950 years old.|God told me exactly how long, wide and tall to build something.|I sent out a raven and a dove.|I built the ark.", "Noah", "Abraham", "Methuselah", "Moses"],
    ["I grew up in a palace, though I wasn't born royal.|I spent 40 years looking after sheep in Midian.|God spoke to me from a bush that burned but didn't burn up.|I led Israel through the Red Sea.", "Moses", "Joseph", "Aaron", "Joshua"],
    ["I was the youngest of eight brothers.|I played the harp for a troubled king.|I wrote many of the Psalms.|I beat Goliath with a sling.", "David", "Solomon", "Saul", "Samuel"],
    ["I was my father's favorite son.|My brothers threw me into a pit.|I explained Pharaoh's dreams about cows and grain.|I had a coat of many colors.", "Joseph", "Benjamin", "Jacob", "Daniel"],
    ["I was taken to Babylon as a young man.|I wouldn't eat the king's rich food.|I read mysterious writing on a wall.|God shut the lions' mouths for me.", "Daniel", "Ezekiel", "Nehemiah", "Jeremiah"],
    ["My cousin Mordecai raised me.|I won a royal beauty contest.|I went to the king without being called, and risked my life.|I became queen of Persia and saved my people.", "Esther", "Ruth", "Deborah", "Miriam"],
    ["I bought a ticket on a ship to Tarshish.|I slept below deck during a terrible storm.|I preached to Nineveh, then sulked about a plant.|A great fish swallowed me.", "Jonah", "Elijah", "Paul", "Peter"],
    ["I was a fisherman with my brother Andrew.|Jesus called me the rock.|I said I didn't know Jesus three times.|I walked on water, for a moment.", "Peter", "John", "James", "Thomas"],
    ["I was born in Tarsus.|I made tents for a living.|I was blinded on the road to Damascus.|I wrote many letters in the New Testament, like Romans.", "Paul", "Peter", "Timothy", "Barnabas"],
    ["I was engaged to a carpenter.|The angel Gabriel visited me.|I sang, \"My soul doth magnify the Lord.\"|I gave birth to Jesus in Bethlehem.", "Mary", "Elizabeth", "Martha", "Hannah"],
    ["I was set apart as a Nazirite from birth.|I tore a lion apart with my bare hands.|Delilah betrayed me.|My strength was in my long hair.", "Samson", "Gideon", "Goliath", "Saul"],
    ["I left Ur to go where God would show me.|God changed my name.|God said my family would be as many as the stars.|I became a father at 100 years old.", "Abraham", "Isaac", "Noah", "Jacob"],
    ["Ravens brought me food.|I challenged the prophets of Baal on Mount Carmel.|I heard God in a still, small voice.|I went up to heaven in a whirlwind.", "Elijah", "Elisha", "Moses", "Isaiah"],
    ["I was a chief tax collector in Jericho.|I promised to pay back four times what I took.|Jesus invited himself to my house.|I was short, so I climbed a tree to see Jesus.", "Zacchaeus", "Matthew", "Nicodemus", "Bartimaeus"],
    ["I came from Moab.|I said, \"Whither thou goest, I will go.\"|I gathered leftover grain in Boaz's field.|I became King David's great-grandmother.", "Ruth", "Naomi", "Esther", "Rahab"],
    ["My sisters were Mary and Martha.|I lived in Bethany.|Jesus wept when I died.|Jesus raised me after four days in the tomb.", "Lazarus", "Jairus", "Nicodemus", "Simon"],
    ["I came from Gath.|I was over nine feet tall.|My armor weighed 5,000 shekels.|A shepherd boy beat me with one stone.", "Goliath", "Samson", "Pharaoh", "Herod"],
    ["I named all the animals.|God made me from the dust of the ground.|I lived 930 years.|I was the first man.", "Adam", "Noah", "Seth", "Enoch"],
    ["I was a tax collector before I followed Jesus.|I was also called Levi.|I threw a big dinner for Jesus and my friends.|I wrote the first book of the New Testament.", "Matthew", "Zacchaeus", "Luke", "Mark"],
    ["I married Rebekah.|My father almost sacrificed me on a mountain.|I was born when my mother was 90.|I was the father of Jacob and Esau.", "Isaac", "Abraham", "Ishmael", "Laban"],
  ]},
  kids: { name: "Kids", qs: [
    ["I had a big boat full of animals.|It rained for 40 days and 40 nights.|God put a rainbow in the sky for me.|I built the ark.", "Noah", "Moses", "David", "Jonah"],
    ["I was a shepherd boy.|I played the harp.|I picked up five smooth stones.|I beat the giant Goliath.", "David", "Samson", "Joseph", "Daniel"],
    ["I prayed three times a day.|The king made a rule against praying.|I spent a night with hungry lions.|God shut the lions' mouths.", "Daniel", "Jonah", "Paul", "David"],
    ["God told me to go to Nineveh.|I ran away on a ship.|There was a big storm.|A huge fish swallowed me.", "Jonah", "Peter", "Noah", "Moses"],
    ["My brothers were jealous of me.|I had dreams about stars and wheat.|I became a ruler in Egypt.|My dad gave me a coat of many colors.", "Joseph", "David", "Moses", "Daniel"],
    ["I was very short.|I lived in Jericho.|Jesus came to my house for dinner.|I climbed a tree to see Jesus.", "Zacchaeus", "Peter", "Lazarus", "Matthew"],
    ["I was a fisherman.|Jesus called me to follow him.|I tried to walk on water.|My name means rock.", "Peter", "Paul", "John", "Andrew"],
    ["I was a baby in a basket.|A princess found me in the river.|I talked to God at a burning bush.|I parted the Red Sea.", "Moses", "Noah", "Joseph", "Samuel"],
  ]},
};
module.exports = { CATS };
