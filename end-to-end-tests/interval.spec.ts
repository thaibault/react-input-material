import {formatEndUserTime} from 'react-generic-tools/endToEndTestHelper.js'

import {expect, test} from '@playwright/test'

import interval from '../src/components/Interval/harness'

test(
    'Interval can get start and end values via harness.',
    async ({page}) => {
        // given
        await page.goto('/')
        await page.locator('.tab-bar__tap-interval').click()

        const intervalHarness = interval(page.locator(
            '.playground__inputs__interval .interval'
        ).first())

        // when
        /*
            NOTE: Use fixed times within one day since an interval ending
            after midnight would depend on the current time of day.
        */
        const now = new Date()
        now.setHours(10, 0, 0, 0)
        const later = new Date(now)
        later.setHours(11)
        const formattedStartTime = formatEndUserTime(now)
        const formattedEndTime = formatEndUserTime(later)

        await intervalHarness.fill(now, later)

        // then
        expect(await intervalHarness.startInputValue())
            .toStrictEqual(formattedStartTime)
        expect(await intervalHarness.endInputValue())
            .toStrictEqual(formattedEndTime)
    }
)
