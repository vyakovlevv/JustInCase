import pytest
from conftest import heir_param, time_travel

ONE_DAY     = 86_400
THIRTY_DAYS = 30 * ONE_DAY


# ══════════════════════════════════════════════════════════════════════════════
# setup()
# ══════════════════════════════════════════════════════════════════════════════

class TestSetup:
    def test_creates_will_with_correct_interval(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        _, interval, _, _, _ = contract.functions.getWill(owner).call()
        assert interval == THIRTY_DAYS

    def test_creates_will_with_correct_heirs(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        _, _, _, heirs, _ = contract.functions.getWill(owner).call()
        assert len(heirs) == 1
        assert heirs[0][0] == heir1
        assert heirs[0][1] == 5000

    def test_sets_lastping_to_current_timestamp(self, contract, w3, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        last_ping, _, _, _, _ = contract.functions.getWill(owner).call()
        now = w3.eth.get_block("latest")["timestamp"]
        assert abs(last_ping - now) <= 2

    def test_emits_pinged(self, contract, w3, owner, heir1):
        tx = contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        events = contract.events.Pinged().process_receipt(w3.eth.get_transaction_receipt(tx))
        assert len(events) == 1
        assert events[0]["args"]["owner"] == owner
        assert events[0]["args"]["nextDeadline"] > 0

    def test_two_heirs_stored(self, contract, owner, heir1, heir2):
        contract.functions.setup(
            THIRTY_DAYS, [heir_param(heir1, 3000), heir_param(heir2, 4000)], []
        ).transact({"from": owner})
        _, _, _, heirs, _ = contract.functions.getWill(owner).call()
        assert len(heirs) == 2

    def test_100_percent_allowed(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 10000)], []).transact({"from": owner})
        _, _, _, heirs, _ = contract.functions.getWill(owner).call()
        assert heirs[0][1] == 10000

    def test_overrides_previous_will(self, contract, owner, heir1, heir2):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        contract.functions.setup(10 * ONE_DAY, [heir_param(heir2, 3000)], []).transact({"from": owner})
        _, interval, _, heirs, _ = contract.functions.getWill(owner).call()
        assert interval == 10 * ONE_DAY
        assert len(heirs) == 1
        assert heirs[0][0] == heir2

    def test_stores_tokens(self, contract, token, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [token.address]).transact({"from": owner})
        _, _, _, _, tokens = contract.functions.getWill(owner).call()
        assert token.address in tokens

    def test_clears_tokens_on_re_setup(self, contract, token, owner, heir1, heir2):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [token.address]).transact({"from": owner})
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir2, 3000)], []).transact({"from": owner})
        _, _, _, _, tokens = contract.functions.getWill(owner).call()
        assert len(tokens) == 0

    def test_zero_interval_reverts(self, contract, owner, heir1):
        with pytest.raises(Exception):
            contract.functions.setup(0, [heir_param(heir1, 5000)], []).transact({"from": owner})

    def test_share_sum_over_100_reverts(self, contract, owner, heir1, heir2):
        with pytest.raises(Exception):
            contract.functions.setup(
                THIRTY_DAYS, [heir_param(heir1, 6000), heir_param(heir2, 5000)], []
            ).transact({"from": owner})

    def test_zero_address_heir_reverts(self, contract, owner):
        zero = "0x0000000000000000000000000000000000000000"
        with pytest.raises(Exception):
            contract.functions.setup(THIRTY_DAYS, [heir_param(zero, 5000)], []).transact({"from": owner})

    def test_zero_share_reverts(self, contract, owner, heir1):
        with pytest.raises(Exception):
            contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 0)], []).transact({"from": owner})

    def test_zero_address_token_reverts(self, contract, owner, heir1):
        zero = "0x0000000000000000000000000000000000000000"
        with pytest.raises(Exception):
            contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [zero]).transact({"from": owner})


# ══════════════════════════════════════════════════════════════════════════════
# ping()
# ══════════════════════════════════════════════════════════════════════════════

class TestPing:
    def test_resets_lastping(self, contract, tester, w3, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        time_travel(tester, w3, ONE_DAY)

        contract.functions.ping().transact({"from": owner})

        last_ping, _, _, _, _ = contract.functions.getWill(owner).call()
        now = w3.eth.get_block("latest")["timestamp"]
        assert abs(last_ping - now) <= 2

    def test_emits_pinged(self, contract, w3, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        tx = contract.functions.ping().transact({"from": owner})
        events = contract.events.Pinged().process_receipt(w3.eth.get_transaction_receipt(tx))
        assert len(events) == 1
        assert events[0]["args"]["owner"] == owner

    def test_keeps_will_alive_after_near_expiry(self, contract, tester, w3, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        time_travel(tester, w3, THIRTY_DAYS - ONE_DAY)
        contract.functions.ping().transact({"from": owner})
        time_travel(tester, w3, THIRTY_DAYS - ONE_DAY)
        assert not contract.functions.isExpired(owner).call()


# ══════════════════════════════════════════════════════════════════════════════
# addHeir()
# ══════════════════════════════════════════════════════════════════════════════

class TestAddHeir:
    def test_adds_new_heir(self, contract, owner, heir1, heir2):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        contract.functions.addHeir(heir2, 3000).transact({"from": owner})
        _, _, _, heirs, _ = contract.functions.getWill(owner).call()
        assert any(h[0] == heir2 for h in heirs)

    def test_updates_share_of_existing_heir(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        contract.functions.addHeir(heir1, 2000).transact({"from": owner})
        _, _, _, heirs, _ = contract.functions.getWill(owner).call()
        assert len(heirs) == 1
        assert heirs[0][1] == 2000

    def test_does_not_duplicate_heir(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        contract.functions.addHeir(heir1, 7000).transact({"from": owner})
        _, _, _, heirs, _ = contract.functions.getWill(owner).call()
        assert len(heirs) == 1

    def test_emits_heir_added(self, contract, w3, owner, heir1, heir2):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        tx = contract.functions.addHeir(heir2, 2000).transact({"from": owner})
        events = contract.events.HeirAdded().process_receipt(w3.eth.get_transaction_receipt(tx))
        assert len(events) == 1
        assert events[0]["args"]["heir"] == heir2
        assert events[0]["args"]["shareBps"] == 2000

    def test_self_reverts(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        with pytest.raises(Exception):
            contract.functions.addHeir(owner, 1000).transact({"from": owner})

    def test_zero_address_reverts(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        zero = "0x0000000000000000000000000000000000000000"
        with pytest.raises(Exception):
            contract.functions.addHeir(zero, 1000).transact({"from": owner})

    def test_zero_share_reverts(self, contract, owner, heir1, heir2):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        with pytest.raises(Exception):
            contract.functions.addHeir(heir2, 0).transact({"from": owner})

    def test_total_over_100_reverts(self, contract, owner, heir1, heir2):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 6000)], []).transact({"from": owner})
        with pytest.raises(Exception):
            contract.functions.addHeir(heir2, 5000).transact({"from": owner})

    def test_exactly_100_after_add_allowed(self, contract, owner, heir1, heir2):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 6000)], []).transact({"from": owner})
        contract.functions.addHeir(heir2, 4000).transact({"from": owner})
        _, _, _, heirs, _ = contract.functions.getWill(owner).call()
        total = sum(h[1] for h in heirs)
        assert total == 10000


# ══════════════════════════════════════════════════════════════════════════════
# removeHeir()
# ══════════════════════════════════════════════════════════════════════════════

class TestRemoveHeir:
    def test_removes_heir(self, contract, owner, heir1, heir2):
        contract.functions.setup(
            THIRTY_DAYS, [heir_param(heir1, 5000), heir_param(heir2, 3000)], []
        ).transact({"from": owner})
        contract.functions.removeHeir(heir1).transact({"from": owner})
        _, _, _, heirs, _ = contract.functions.getWill(owner).call()
        assert all(h[0] != heir1 for h in heirs)

    def test_remaining_heir_preserved(self, contract, owner, heir1, heir2):
        contract.functions.setup(
            THIRTY_DAYS, [heir_param(heir1, 5000), heir_param(heir2, 3000)], []
        ).transact({"from": owner})
        contract.functions.removeHeir(heir1).transact({"from": owner})
        _, _, _, heirs, _ = contract.functions.getWill(owner).call()
        assert len(heirs) == 1
        assert heirs[0][0] == heir2
        assert heirs[0][1] == 3000

    def test_emits_heir_removed(self, contract, w3, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        tx = contract.functions.removeHeir(heir1).transact({"from": owner})
        events = contract.events.HeirRemoved().process_receipt(w3.eth.get_transaction_receipt(tx))
        assert len(events) == 1
        assert events[0]["args"]["heir"] == heir1

    def test_not_found_reverts(self, contract, owner, heir1, stranger):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        with pytest.raises(Exception):
            contract.functions.removeHeir(stranger).transact({"from": owner})

    def test_list_empty_after_removing_only_heir(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        contract.functions.removeHeir(heir1).transact({"from": owner})
        _, _, _, heirs, _ = contract.functions.getWill(owner).call()
        assert len(heirs) == 0


# ══════════════════════════════════════════════════════════════════════════════
# addToken() / removeToken()
# ══════════════════════════════════════════════════════════════════════════════

class TestTokenManagement:
    def test_setup_stores_tokens(self, contract, token, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [token.address]).transact({"from": owner})
        _, _, _, _, tokens = contract.functions.getWill(owner).call()
        assert token.address in tokens

    def test_add_token_stores_it(self, contract, token, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        contract.functions.addToken(token.address).transact({"from": owner})
        _, _, _, _, tokens = contract.functions.getWill(owner).call()
        assert token.address in tokens

    def test_add_token_emits_event(self, contract, token, w3, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        tx = contract.functions.addToken(token.address).transact({"from": owner})
        events = contract.events.TokenAdded().process_receipt(w3.eth.get_transaction_receipt(tx))
        assert len(events) == 1
        assert events[0]["args"]["token"] == token.address

    def test_add_duplicate_token_reverts(self, contract, token, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [token.address]).transact({"from": owner})
        with pytest.raises(Exception):
            contract.functions.addToken(token.address).transact({"from": owner})

    def test_add_zero_address_reverts(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        zero = "0x0000000000000000000000000000000000000000"
        with pytest.raises(Exception):
            contract.functions.addToken(zero).transact({"from": owner})

    def test_remove_token_deletes_it(self, contract, token, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [token.address]).transact({"from": owner})
        contract.functions.removeToken(token.address).transact({"from": owner})
        _, _, _, _, tokens = contract.functions.getWill(owner).call()
        assert token.address not in tokens

    def test_remove_token_emits_event(self, contract, token, w3, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [token.address]).transact({"from": owner})
        tx = contract.functions.removeToken(token.address).transact({"from": owner})
        events = contract.events.TokenRemoved().process_receipt(w3.eth.get_transaction_receipt(tx))
        assert len(events) == 1
        assert events[0]["args"]["token"] == token.address

    def test_remove_nonexistent_token_reverts(self, contract, token, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        with pytest.raises(Exception):
            contract.functions.removeToken(token.address).transact({"from": owner})

    def test_add_token_reverts_after_claim(self, contract, token, tester, w3, owner, heir1):
        supply = token.functions.balanceOf(owner).call()
        token.functions.approve(contract.address, supply).transact({"from": owner})
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [token.address]).transact({"from": owner})
        time_travel(tester, w3, THIRTY_DAYS + 1)
        contract.functions.claim(owner, token.address).transact({"from": heir1})
        any_addr = w3.eth.accounts[5]
        with pytest.raises(Exception):
            contract.functions.addToken(any_addr).transact({"from": owner})

    def test_remove_token_reverts_after_claim(self, contract, token, tester, w3, owner, heir1):
        supply = token.functions.balanceOf(owner).call()
        token.functions.approve(contract.address, supply).transact({"from": owner})
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [token.address]).transact({"from": owner})
        time_travel(tester, w3, THIRTY_DAYS + 1)
        contract.functions.claim(owner, token.address).transact({"from": heir1})
        with pytest.raises(Exception):
            contract.functions.removeToken(token.address).transact({"from": owner})

    def test_cancel_clears_tokens(self, contract, token, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [token.address]).transact({"from": owner})
        contract.functions.cancelWill().transact({"from": owner})
        _, _, _, _, tokens = contract.functions.getWill(owner).call()
        assert len(tokens) == 0


# ══════════════════════════════════════════════════════════════════════════════
# setInterval()
# ══════════════════════════════════════════════════════════════════════════════

class TestSetInterval:
    def test_updates_interval(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        contract.functions.setInterval(10 * ONE_DAY).transact({"from": owner})
        _, interval, _, _, _ = contract.functions.getWill(owner).call()
        assert interval == 10 * ONE_DAY

    def test_emits_interval_updated(self, contract, w3, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        tx = contract.functions.setInterval(10 * ONE_DAY).transact({"from": owner})
        events = contract.events.IntervalUpdated().process_receipt(w3.eth.get_transaction_receipt(tx))
        assert len(events) == 1
        assert events[0]["args"]["newInterval"] == 10 * ONE_DAY

    def test_zero_reverts(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        with pytest.raises(Exception):
            contract.functions.setInterval(0).transact({"from": owner})

    def test_shortening_interval_can_cause_immediate_expiry(self, contract, tester, w3, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        time_travel(tester, w3, 2 * ONE_DAY)
        contract.functions.setInterval(ONE_DAY).transact({"from": owner})
        assert contract.functions.isExpired(owner).call()


# ══════════════════════════════════════════════════════════════════════════════
# cancelWill()
# ══════════════════════════════════════════════════════════════════════════════

class TestCancelWill:
    def test_resets_interval_to_zero(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        contract.functions.cancelWill().transact({"from": owner})
        _, interval, _, _, _ = contract.functions.getWill(owner).call()
        assert interval == 0

    def test_clears_heir_list(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        contract.functions.cancelWill().transact({"from": owner})
        _, _, _, heirs, _ = contract.functions.getWill(owner).call()
        assert len(heirs) == 0

    def test_clears_token_list(self, contract, token, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [token.address]).transact({"from": owner})
        contract.functions.cancelWill().transact({"from": owner})
        _, _, _, _, tokens = contract.functions.getWill(owner).call()
        assert len(tokens) == 0

    def test_emits_will_cancelled(self, contract, w3, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        tx = contract.functions.cancelWill().transact({"from": owner})
        events = contract.events.WillCancelled().process_receipt(w3.eth.get_transaction_receipt(tx))
        assert len(events) == 1
        assert events[0]["args"]["owner"] == owner

    def test_no_will_reverts(self, contract, owner):
        with pytest.raises(Exception):
            contract.functions.cancelWill().transact({"from": owner})

    def test_can_setup_again_after_cancel(self, contract, owner, heir1, heir2):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        contract.functions.cancelWill().transact({"from": owner})
        contract.functions.setup(10 * ONE_DAY, [heir_param(heir2, 3000)], []).transact({"from": owner})
        _, interval, _, heirs, _ = contract.functions.getWill(owner).call()
        assert interval == 10 * ONE_DAY
        assert heirs[0][0] == heir2


# ══════════════════════════════════════════════════════════════════════════════
# claim()
# ══════════════════════════════════════════════════════════════════════════════

class TestClaim:
    def _prepare(self, contract, token, tester, w3, owner, heir1, share_bps=5000):
        supply = token.functions.balanceOf(owner).call()
        token.functions.approve(contract.address, supply).transact({"from": owner})
        contract.functions.setup(
            THIRTY_DAYS, [heir_param(heir1, share_bps)], [token.address]
        ).transact({"from": owner})
        time_travel(tester, w3, THIRTY_DAYS + 1)
        return supply

    def test_transfers_correct_amount(self, contract, token, tester, w3, owner, heir1):
        supply = self._prepare(contract, token, tester, w3, owner, heir1, share_bps=5000)
        before = token.functions.balanceOf(heir1).call()
        contract.functions.claim(owner, token.address).transact({"from": heir1})
        after = token.functions.balanceOf(heir1).call()
        assert after - before == supply * 5000 // 10000

    def test_emits_claimed(self, contract, token, tester, w3, owner, heir1):
        self._prepare(contract, token, tester, w3, owner, heir1)
        tx = contract.functions.claim(owner, token.address).transact({"from": heir1})
        events = contract.events.Claimed().process_receipt(w3.eth.get_transaction_receipt(tx))
        assert len(events) == 1
        assert events[0]["args"]["heir"]  == heir1
        assert events[0]["args"]["token"] == token.address

    def test_marks_has_claimed(self, contract, token, tester, w3, owner, heir1):
        self._prepare(contract, token, tester, w3, owner, heir1)
        contract.functions.claim(owner, token.address).transact({"from": heir1})
        assert contract.functions.hasClaimed(owner, token.address, heir1).call()

    def test_reduces_owner_balance(self, contract, token, tester, w3, owner, heir1):
        supply = self._prepare(contract, token, tester, w3, owner, heir1, share_bps=5000)
        contract.functions.claim(owner, token.address).transact({"from": heir1})
        expected_remaining = supply - supply * 5000 // 10000
        assert token.functions.balanceOf(owner).call() == expected_remaining

    def test_before_expiry_reverts(self, contract, token, owner, heir1):
        supply = token.functions.balanceOf(owner).call()
        token.functions.approve(contract.address, supply).transact({"from": owner})
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [token.address]).transact({"from": owner})
        with pytest.raises(Exception):
            contract.functions.claim(owner, token.address).transact({"from": heir1})

    def test_non_heir_reverts(self, contract, token, tester, w3, owner, heir1, stranger):
        self._prepare(contract, token, tester, w3, owner, heir1)
        with pytest.raises(Exception):
            contract.functions.claim(owner, token.address).transact({"from": stranger})

    def test_double_claim_reverts(self, contract, token, tester, w3, owner, heir1):
        self._prepare(contract, token, tester, w3, owner, heir1)
        contract.functions.claim(owner, token.address).transact({"from": heir1})
        with pytest.raises(Exception):
            contract.functions.claim(owner, token.address).transact({"from": heir1})

    def test_token_not_in_will_reverts(self, contract, token, tester, w3, owner, heir1):
        supply = token.functions.balanceOf(owner).call()
        token.functions.approve(contract.address, supply).transact({"from": owner})
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        time_travel(tester, w3, THIRTY_DAYS + 1)
        with pytest.raises(Exception):
            contract.functions.claim(owner, token.address).transact({"from": heir1})

    def test_two_heirs_each_receive_their_share(self, contract, token, tester, w3, owner, heir1, heir2):
        supply = token.functions.balanceOf(owner).call()
        token.functions.approve(contract.address, supply).transact({"from": owner})
        contract.functions.setup(
            THIRTY_DAYS, [heir_param(heir1, 3000), heir_param(heir2, 4000)], [token.address]
        ).transact({"from": owner})
        time_travel(tester, w3, THIRTY_DAYS + 1)

        before1 = token.functions.balanceOf(heir1).call()
        contract.functions.claim(owner, token.address).transact({"from": heir1})
        after1 = token.functions.balanceOf(heir1).call()
        assert after1 - before1 == supply * 3000 // 10000

        remaining = token.functions.balanceOf(owner).call()
        before2 = token.functions.balanceOf(heir2).call()
        contract.functions.claim(owner, token.address).transact({"from": heir2})
        after2 = token.functions.balanceOf(heir2).call()
        assert after2 - before2 == remaining * 4000 // 10000

    def test_zero_balance_claim_transfers_nothing(self, contract, token, tester, w3, owner, heir1):
        supply = token.functions.balanceOf(owner).call()
        token.functions.approve(contract.address, supply).transact({"from": owner})
        token.functions.transfer(heir2 := w3.eth.accounts[4], supply).transact({"from": owner})
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [token.address]).transact({"from": owner})
        time_travel(tester, w3, THIRTY_DAYS + 1)
        before = token.functions.balanceOf(heir1).call()
        contract.functions.claim(owner, token.address).transact({"from": heir1})
        assert token.functions.balanceOf(heir1).call() == before


# ══════════════════════════════════════════════════════════════════════════════
# Claim lock — parameters frozen after first claim
# ══════════════════════════════════════════════════════════════════════════════

class TestClaimLock:
    def _setup_and_claim(self, contract, token, tester, w3, owner, heir1, share_bps=5000):
        supply = token.functions.balanceOf(owner).call()
        token.functions.approve(contract.address, supply).transact({"from": owner})
        contract.functions.setup(
            THIRTY_DAYS, [heir_param(heir1, share_bps)], [token.address]
        ).transact({"from": owner})
        time_travel(tester, w3, THIRTY_DAYS + 1)
        contract.functions.claim(owner, token.address).transact({"from": heir1})

    def test_setup_reverts_after_claim(self, contract, token, tester, w3, owner, heir1, heir2):
        self._setup_and_claim(contract, token, tester, w3, owner, heir1)
        with pytest.raises(Exception):
            contract.functions.setup(THIRTY_DAYS, [heir_param(heir2, 3000)], []).transact({"from": owner})

    def test_add_heir_reverts_after_claim(self, contract, token, tester, w3, owner, heir1, heir2):
        self._setup_and_claim(contract, token, tester, w3, owner, heir1)
        with pytest.raises(Exception):
            contract.functions.addHeir(heir2, 2000).transact({"from": owner})

    def test_remove_heir_reverts_after_claim(self, contract, token, tester, w3, owner, heir1):
        self._setup_and_claim(contract, token, tester, w3, owner, heir1)
        with pytest.raises(Exception):
            contract.functions.removeHeir(heir1).transact({"from": owner})

    def test_set_interval_reverts_after_claim(self, contract, token, tester, w3, owner, heir1):
        self._setup_and_claim(contract, token, tester, w3, owner, heir1)
        with pytest.raises(Exception):
            contract.functions.setInterval(10 * ONE_DAY).transact({"from": owner})

    def test_cancel_will_succeeds_after_claim(self, contract, token, tester, w3, owner, heir1):
        self._setup_and_claim(contract, token, tester, w3, owner, heir1)
        contract.functions.cancelWill().transact({"from": owner})
        _, interval, _, heirs, tokens = contract.functions.getWill(owner).call()
        assert interval == 0
        assert len(heirs) == 0
        assert len(tokens) == 0

    def test_setup_allowed_after_cancel_post_claim(self, contract, token, tester, w3, owner, heir1, heir2):
        self._setup_and_claim(contract, token, tester, w3, owner, heir1)
        contract.functions.cancelWill().transact({"from": owner})
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir2, 3000)], []).transact({"from": owner})
        _, interval, _, heirs, _ = contract.functions.getWill(owner).call()
        assert interval == THIRTY_DAYS
        assert heirs[0][0] == heir2


# ══════════════════════════════════════════════════════════════════════════════
# View functions
# ══════════════════════════════════════════════════════════════════════════════

class TestViewFunctions:
    def test_get_will_returns_zeros_if_no_will(self, contract, owner):
        last_ping, interval, deadline, heirs, tokens = contract.functions.getWill(owner).call()
        assert interval == 0
        assert len(heirs) == 0
        assert len(tokens) == 0

    def test_deadline_equals_lastping_plus_interval(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        last_ping, interval, deadline, _, _ = contract.functions.getWill(owner).call()
        assert deadline == last_ping + interval

    def test_is_expired_false_before_deadline(self, contract, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        assert not contract.functions.isExpired(owner).call()

    def test_is_expired_true_after_deadline(self, contract, tester, w3, owner, heir1):
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], []).transact({"from": owner})
        time_travel(tester, w3, THIRTY_DAYS + 1)
        assert contract.functions.isExpired(owner).call()

    def test_is_expired_false_for_no_will(self, contract, stranger):
        assert not contract.functions.isExpired(stranger).call()

    def test_has_claimed_false_before_claim(self, contract, token, tester, w3, owner, heir1):
        supply = token.functions.balanceOf(owner).call()
        token.functions.approve(contract.address, supply).transact({"from": owner})
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [token.address]).transact({"from": owner})
        time_travel(tester, w3, THIRTY_DAYS + 1)
        assert not contract.functions.hasClaimed(owner, token.address, heir1).call()

    def test_has_claimed_true_after_claim(self, contract, token, tester, w3, owner, heir1):
        supply = token.functions.balanceOf(owner).call()
        token.functions.approve(contract.address, supply).transact({"from": owner})
        contract.functions.setup(THIRTY_DAYS, [heir_param(heir1, 5000)], [token.address]).transact({"from": owner})
        time_travel(tester, w3, THIRTY_DAYS + 1)
        contract.functions.claim(owner, token.address).transact({"from": heir1})
        assert contract.functions.hasClaimed(owner, token.address, heir1).call()
