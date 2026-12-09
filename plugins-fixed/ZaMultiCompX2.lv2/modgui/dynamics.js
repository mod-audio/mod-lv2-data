function (event) {
    var state = event.data;
    if (event.type === "start") {
        var canvas = event.icon.find(".za-plot canvas")[0];
        if (!canvas) return;
        state.values = {};
        event.ports.forEach(function (port) { state.values[port.symbol] = port.value; });
        var readings = {};
        event.icon.find(".za-reading").each(function () {
            var symbol = this.dataset.symbol;
            readings[symbol] = this;

        });
        state.updateReading = function (symbol, value) {
            var field = readings[symbol];
            if (!field) return;
            field.textContent = symbol.startsWith("rat") ? Number(value.toFixed(2)) + ":1" :
                Number(value.toFixed(1)).toString();
        };
        Object.keys(readings).forEach(function (symbol) {
            state.updateReading(symbol, state.values[symbol]);
        });
        var detector = event.icon.find('[mod-port-symbol="stereodet"]')[0];
        [["linked", ".za-detector"], ["bassmono", ".za-bass-mono"]].forEach(function (item) {
            var wrapper = event.icon.find(item[1])[0];
            if (state.values[item[0]] === undefined) wrapper.remove();
            else wrapper.hidden = false;
        });
        var switches = event.icon.find(".za-switch").toArray();
        var rows = event.icon.find(".za-band").toArray();
        var colors = rows.map(function (row) { return row.style.getPropertyValue("--band"); });
        var levels = ["outlo", "outmed", "outhi"];
        // The native 4.2 display maps both axes from -56 to -1 dB.
        var left = 34, top = 7, width = 178, height = 132;
        function x(db) { return left + (db + 56) * width / 55; }
        function y(db) { return top + (-1 - db) * height / 55; }
        function transfer(input, threshold, ratio, knee) {
            var width = knee * 6 + 0.01;
            var over = input - threshold;
            if (over < -width / 2) return input;
            if (over > width / 2) return threshold + over / ratio;
            var bend = over + width / 2;
            return input + (1 / ratio - 1) * bend * bend / (2 * width);
        }
        state.draw = function () {
            state.pending = false;
            var v = state.values, ctx = canvas.getContext("2d");
            switches.forEach(function (button) {
                button.setAttribute("aria-pressed", String(v[button.getAttribute("mod-port-symbol")] > 0.5));
            });
            detector.parentElement.hidden = v.linked === 2;
            ctx.setTransform(2, 0, 0, 2, 0, 0);
            ctx.clearRect(0, 0, 220, 170);
            ctx.font = "10px Arial"; ctx.lineWidth = 0.7;
            [-48, -36, -24, -12].forEach(function (db) {
                ctx.strokeStyle = "#46565d"; ctx.beginPath();
                ctx.moveTo(x(db), top); ctx.lineTo(x(db), top + height);
                ctx.moveTo(left, y(db)); ctx.lineTo(left + width, y(db)); ctx.stroke();
                ctx.fillStyle = "#afbec4"; ctx.textAlign = "center"; ctx.fillText(db, x(db), 151);
                ctx.textAlign = "right"; ctx.fillText(db, left - 3, y(db) + 3);
            });
            ctx.textAlign = "center"; ctx.fillText("Input (dB)", left + width / 2, 166);
            ctx.save(); ctx.translate(9, top + height / 2); ctx.rotate(-Math.PI / 2);
            ctx.fillText("Output (dB)", 0, 0); ctx.restore();
            ctx.strokeStyle = "#78888d"; ctx.strokeRect(left, top, width, height);
            ctx.save(); ctx.beginPath(); ctx.rect(left, top, width, height); ctx.clip();
            var solo = v.listen1 || v.listen2 || v.listen3;
            rows.forEach(function (row, index) {
                var n = index + 1, active = v["toggle" + n] > 0.5;

                var reduction = active ? Math.max(0, v["gr" + n]) : 0;
                row.querySelector("b").textContent = active ? reduction.toFixed(1) + " dB" : "OFF";
                row.querySelector("i").style.width = Math.min(100, reduction * 5) + "%";
                if (solo && !v["listen" + n]) return;
                var offset = v.globalgain + v["mak" + n];
                function curveY(input) {
                    return y(transfer(input, v["thr" + n], v["rat" + n], v["kn" + n]) + offset);
                }
                ctx.setLineDash(active ? [] : [3, 3]);
                ctx.globalAlpha = active ? 1 : 0.6;
                ctx.strokeStyle = ctx.fillStyle = colors[index];
                ctx.lineWidth = 1.6; ctx.beginPath();
                for (var i = 0; i <= width; i++) {
                    var input = -56 + 55 * i / width;
                    if (i === 0) ctx.moveTo(left, curveY(input));
                    else ctx.lineTo(left + i, curveY(input));
                }
                ctx.stroke();
                if (active && state.received[levels[index]]) {
                    var level = v[levels[index]];
                    ctx.beginPath(); ctx.arc(x(level), curveY(level), 2.8, 0, 2 * Math.PI); ctx.fill();
                }
            });
            ctx.restore();
        };
        state.received = {};
        state.draw();
    } else if (event.type === "change" && state.draw && Number.isFinite(event.value) && event.symbol) {
        state.updateReading(event.symbol, event.value);
        state.values[event.symbol] = event.value;
        state.received[event.symbol] = true;
        if (!state.pending) {
            state.pending = true;
            requestAnimationFrame(state.draw);
        }
    }
}
